import { REST, Routes } from "discord.js";
import { commandDefinitions } from "./commands.js";
import { config } from "./config.js";
import { logger } from "./logger.js";

const rest = new REST({ version: "10" }).setToken(config.discordToken);

if (config.discordGuildId) {
  await rest.put(
    Routes.applicationGuildCommands(config.discordClientId, config.discordGuildId),
    { body: commandDefinitions }
  );
  logger.info("Registered guild slash commands", {
    guildId: config.discordGuildId,
    count: commandDefinitions.length
  });
} else {
  await rest.put(Routes.applicationCommands(config.discordClientId), {
    body: commandDefinitions
  });
  logger.info("Registered global slash commands", {
    count: commandDefinitions.length
  });
}
