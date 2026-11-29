export async function loadBotSecrets(env, getSecret) {
  const { AWS_REGION, DISCORD_TOKEN_SECRET_ARN, OPENAI_API_KEY_SECRET_ARN } = env
  const arnPattern = /^arn:aws:secretsmanager:([a-z0-9-]+):\d{12}:secret:[a-zA-Z0-9/_+=.@-]+$/
  if (
    !AWS_REGION ||
    arnPattern.exec(DISCORD_TOKEN_SECRET_ARN)?.[1] !== AWS_REGION ||
    arnPattern.exec(OPENAI_API_KEY_SECRET_ARN)?.[1] !== AWS_REGION ||
    DISCORD_TOKEN_SECRET_ARN === OPENAI_API_KEY_SECRET_ARN
  ) {
    throw new Error("Configure two distinct Secrets Manager ARNs in AWS_REGION.")
  }

  async function read(arn, label) {
    try {
      const value = await getSecret(arn)
      if (typeof value !== "string" || !value.trim() || /\s/.test(value.trim())) throw new Error()
      return value.trim()
    } catch {
      throw new Error(`Could not load the ${label} from AWS Secrets Manager.`)
    }
  }

  const [token, modelKey] = await Promise.all([
    read(DISCORD_TOKEN_SECRET_ARN, "Discord token"),
    read(OPENAI_API_KEY_SECRET_ARN, "OpenAI API key"),
  ])
  return { token, modelKey }
}
