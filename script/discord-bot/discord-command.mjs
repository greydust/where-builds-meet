export const commandName = "wbm"
export const questionLimit = 850
const messageLimit = 2000

export function commandJob(interaction) {
  if (!interaction.guildId) return
  const question = interaction.options.getString("question", true).trim()
  if (!question || question.length > questionLimit) return
  return { id: interaction.id, author: interaction.user.id, channel: interaction.channelId, question }
}

function dmHeading(question) {
  const excerpt = question.length > questionLimit ? `${question.slice(0, questionLimit - 1)}…` : question
  return `**Question**\n${excerpt}\n\n**Answer**\n`
}

export function formatDm(question, { answer }) {
  const header = dmHeading(question)
  const limit = messageLimit - header.length
  const suffix = "…\n\nThe full answer is attached."
  const body = answer.length > limit ? `${answer.slice(0, limit - suffix.length)}${suffix}` : answer
  return header + body
}

export function answerAttachment(question, answer) {
  if (typeof answer !== "string" || dmHeading(question).length + answer.length <= messageLimit) return undefined
  return { name: "build-answer.txt", contentType: "text/plain", data: Buffer.from(answer, "utf8") }
}
