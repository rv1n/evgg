import { startBot } from "./bot.js";
import { logger } from "./logger.js";

startBot().catch((error) => {
  logger.error("Failed to start bot", error);
  process.exitCode = 1;
});
