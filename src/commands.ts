import { SlashCommandBuilder } from "discord.js";

export const commandDefinitions = [
  new SlashCommandBuilder()
    .setName("join")
    .setDescription("Подключить бота к вашему голосовому каналу."),
  new SlashCommandBuilder()
    .setName("start-zhenya-counter")
    .setDescription("Начать считать обращения к имени Женя в голосовом канале."),
  new SlashCommandBuilder()
    .setName("stop-zhenya-counter")
    .setDescription("Остановить счетчик и отключить бота от голосового канала."),
  new SlashCommandBuilder()
    .setName("status")
    .setDescription("Показать состояние счетчика обращений к Жене.")
].map((command) => command.toJSON());
