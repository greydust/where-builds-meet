export const commandName = "wbm"
export const questionLimit = 850

export function commandJob(interaction) {
  if (!interaction.guildId) return
  const question = interaction.options.getString("question", true).trim()
  if (!question || question.length > questionLimit) return
  return { id: interaction.id, author: interaction.user.id, channel: interaction.channelId, question }
}

export function formatDm(question, { answer }) {
  const excerpt = question.length > questionLimit ? `${question.slice(0, questionLimit - 1)}…` : question
  const header = `**Question**\n${excerpt}\n\n**Answer**\n`
  const limit = 2000 - header.length
  const body = answer.length > limit ? `${answer.slice(0, limit - 1)}…` : answer
  return header + body
}
