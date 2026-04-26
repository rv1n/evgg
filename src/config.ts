import "dotenv/config";

export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const config = {
  discordToken: requiredEnv("DISCORD_TOKEN"),
  discordClientId: requiredEnv("DISCORD_CLIENT_ID"),
  discordGuildId: process.env.DISCORD_GUILD_ID,
  voskModelPath: process.env.VOSK_MODEL_PATH ?? "./models/vosk-model-small-ru-0.22",
  voskPython: process.env.VOSK_PYTHON ?? "python",
  edgeTtsVoice: process.env.EDGE_TTS_VOICE ?? "ru-RU-SvetlanaNeural"
};
