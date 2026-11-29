import { setTimeout as delay } from "node:timers/promises"

export const transcriptGroup = "/wwm/discord-bot/questions-answers"
export const transcriptStream = "transcripts"

export async function flushTranscripts(queue, publish) {
  const batch = queue.transcriptBatch()
  if (!batch.length) return

  const result = await publish(batch.map(({ timestamp, message }) => ({ timestamp, message })))
  // Future-dated events can be retried. Events outside the retention window cannot be uploaded.
  const retryFrom = result.rejectedLogEventsInfo?.tooNewLogEventStartIndex ?? batch.length
  queue.acknowledgeTranscripts(batch.slice(0, retryFrom).map(({ seq }) => seq))
}

export async function publishTranscripts(queue, publish, signal, onError) {
  while (!signal.aborted) {
    let wait = 3000
    try {
      // oxlint-disable-next-line no-await-in-loop -- Keep only one upload in flight.
      await flushTranscripts(queue, events => publish(events, AbortSignal.any([signal, AbortSignal.timeout(8000)])))
    } catch (error) {
      if (signal.aborted) return
      onError(error)
      wait = 30_000
    }
    // oxlint-disable-next-line no-await-in-loop -- Poll without blocking the Discord worker.
    await delay(wait, undefined, { signal }).catch(() => {})
  }
}
