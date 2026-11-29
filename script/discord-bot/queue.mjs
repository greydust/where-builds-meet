import { DatabaseSync } from "node:sqlite"

const queueCapacity = 10
const retentionMs = 7 * 24 * 60 * 60 * 1000
const transcriptRetentionMs = 14 * 24 * 60 * 60 * 1000
const transcriptBatchSize = 25

export function openQueue(path) {
  const db = new DatabaseSync(path)
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      author TEXT NOT NULL,
      channel TEXT NOT NULL,
      question TEXT NOT NULL,
      created INTEGER NOT NULL,
      dm_channel TEXT,
      dm_message TEXT,
      answer TEXT,
      answer_details TEXT,
      done INTEGER,
      retry_at INTEGER NOT NULL DEFAULT 0,
      failures INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS transcript_outbox (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp INTEGER NOT NULL,
      message TEXT NOT NULL
    );
  `)
  if (
    !db
      .prepare("PRAGMA table_info(jobs)")
      .all()
      .some(column => column.name === "answer_details")
  ) {
    db.exec("ALTER TABLE jobs ADD COLUMN answer_details TEXT")
  }
  const lookup = db.prepare("SELECT id FROM jobs WHERE id = ?")
  const activeByAuthor = db.prepare("SELECT id FROM jobs WHERE author = ? AND done IS NULL LIMIT 1")
  const count = db.prepare("SELECT count(*) AS size FROM jobs WHERE done IS NULL")
  const insert = db.prepare("INSERT INTO jobs (id, author, channel, question, created) VALUES (?, ?, ?, ?, ?)")
  const next = db.prepare("SELECT * FROM jobs WHERE done IS NULL AND retry_at <= ? ORDER BY created, id LIMIT 1")
  const setDm = db.prepare("UPDATE jobs SET dm_channel = ?, dm_message = ?, failures = 0 WHERE id = ?")
  const setAnswer = db.prepare("UPDATE jobs SET answer = ?, answer_details = ?, failures = 0 WHERE id = ?")
  const pending = db.prepare("SELECT * FROM jobs WHERE id = ? AND done IS NULL")
  const finish = db.prepare(
    "UPDATE jobs SET done = ?, question = '', answer = NULL, answer_details = NULL WHERE id = ?",
  )
  const defer = db.prepare("UPDATE jobs SET retry_at = ?, failures = failures + 1 WHERE id = ?")
  const prune = db.prepare("DELETE FROM jobs WHERE done < ?")
  const addTranscript = db.prepare("INSERT INTO transcript_outbox (timestamp, message) VALUES (?, ?)")
  const batch = db.prepare("SELECT seq, timestamp, message FROM transcript_outbox ORDER BY timestamp, seq LIMIT ?")
  const removeTranscript = db.prepare("DELETE FROM transcript_outbox WHERE seq = ?")
  const pruneTranscripts = db.prepare("DELETE FROM transcript_outbox WHERE timestamp < ?")

  function transaction(action) {
    db.exec("BEGIN IMMEDIATE")
    try {
      const result = action()
      db.exec("COMMIT")
      return result
    } catch (error) {
      db.exec("ROLLBACK")
      throw error
    }
  }

  function transcript(type, { id, author, channel, question }, timestamp, fields = {}) {
    addTranscript.run(
      timestamp,
      JSON.stringify({
        event: type,
        event_id: `${id}:${type}`,
        interaction_id: id,
        discord_user_id: author,
        discord_channel_id: channel,
        question: question || null,
        timestamp: new Date(timestamp).toISOString(),
        ...fields,
      }),
    )
  }

  function complete(job, outcome, now) {
    const details = job.answer_details ? JSON.parse(job.answer_details) : null
    transcript("question_finished", job, now, {
      answer: details?.answer ?? job.answer ?? null,
      answer_type: details?.kind ?? null,
      repository_commit: details?.sha ?? null,
      outcome,
    })
    finish.run(now, job.id)
  }

  return {
    enqueue: (job, now = Date.now()) =>
      transaction(() => {
        const { id, author, channel, question } = job
        if (lookup.get(id)) return "duplicate"
        const busy = activeByAuthor.get(author) || count.get().size >= queueCapacity
        insert.run(id, author, channel, question, now)
        transcript("question_received", job, now)
        if (!busy) return "queued"
        complete(job, "busy", now)
        return "busy"
      }),
    next: (now = Date.now()) => next.get(now),
    setDm: (id, channel, message) => setDm.run(channel, message, id),
    setAnswer: (id, content, details) => setAnswer.run(content, JSON.stringify(details), id),
    finish: (id, outcome, now = Date.now()) =>
      transaction(() => {
        const job = pending.get(id)
        if (job) complete(job, outcome, now)
      }),
    defer: (id, now = Date.now()) => defer.run(now + 30_000, id),
    prune(now = Date.now()) {
      prune.run(now - retentionMs)
      pruneTranscripts.run(now - transcriptRetentionMs)
    },
    transcriptBatch: () => batch.all(transcriptBatchSize),
    acknowledgeTranscripts: ids =>
      transaction(() => {
        for (const id of ids) removeTranscript.run(id)
      }),
    close: () => db.close(),
  }
}
