import {
  ChatInputCommandInteraction,
  Client,
  GatewayIntentBits,
  GuildMember,
  MessageFlags,
  PermissionsBitField,
  VoiceBasedChannel
} from "discord.js";
import {
  DiscordGatewayAdapterCreator,
  VoiceConnectionStatus,
  entersState,
  getVoiceConnection,
  joinVoiceChannel
} from "@discordjs/voice";
import { config } from "./config.js";
import { logger } from "./logger.js";
import { VoiceSession } from "./voiceSession.js";

const sessions = new Map<string, VoiceSession>();

export const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages
  ]
});

client.once("clientReady", (readyClient) => {
  logger.info(`Logged in as ${readyClient.user.tag}`);
});

client.on("interactionCreate", async (interaction) => {
  if (!interaction.isChatInputCommand() || !interaction.inCachedGuild()) {
    return;
  }

  try {
    if (interaction.commandName === "join") {
      await handleJoin(interaction);
      return;
    }

    if (interaction.commandName === "start-zhenya-counter") {
      await handleStart(interaction);
      return;
    }

    if (interaction.commandName === "stop-zhenya-counter") {
      await handleStop(interaction);
      return;
    }

    if (interaction.commandName === "status") {
      await handleStatus(interaction);
    }
  } catch (error) {
    logger.error("Command failed", {
      command: interaction.commandName,
      guildId: interaction.guildId,
      error
    });

    const message = `Не удалось выполнить команду: ${getErrorMessage(error)}`;
    if (interaction.deferred || interaction.replied) {
      await interaction.followUp({ content: message, flags: MessageFlags.Ephemeral });
    } else {
      await interaction.reply({ content: message, flags: MessageFlags.Ephemeral });
    }
  }
});

export async function startBot(): Promise<void> {
  await client.login(config.discordToken);
}

async function handleJoin(
  interaction: ChatInputCommandInteraction<"cached">
): Promise<void> {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const voiceChannel = getMemberVoiceChannel(interaction);

  if (!voiceChannel) {
    await interaction.editReply("Сначала зайдите в голосовой канал.");
    return;
  }

  const permissionError = getVoicePermissionError(voiceChannel);
  if (permissionError) {
    await interaction.editReply(permissionError);
    return;
  }

  const session = await joinOrReuseSession(voiceChannel);
  sessions.set(interaction.guildId, session);

  logger.info("Connected to voice channel", {
    guildId: interaction.guildId,
    channelId: voiceChannel.id
  });
  await interaction.editReply(`Подключился к голосовому каналу: ${voiceChannel.name}`);
}

async function handleStart(
  interaction: ChatInputCommandInteraction<"cached">
): Promise<void> {
  await interaction.deferReply();
  const voiceChannel = getMemberVoiceChannel(interaction);

  if (!voiceChannel) {
    await interaction.editReply("Сначала зайдите в голосовой канал.");
    return;
  }

  const permissionError = getVoicePermissionError(voiceChannel);
  if (permissionError) {
    await interaction.editReply(permissionError);
    return;
  }

  const session = await joinOrReuseSession(voiceChannel);
  sessions.set(interaction.guildId, session);
  session.start();

  await interaction.editReply(
    "Бот начал слушать голосовой канал и считать обращения к имени Женя."
  );
}

async function handleStop(
  interaction: ChatInputCommandInteraction<"cached">
): Promise<void> {
  const session = sessions.get(interaction.guildId);

  if (!session) {
    await interaction.reply({
      content: "Активной voice-сессии нет.",
      flags: MessageFlags.Ephemeral
    });
    return;
  }

  session.destroy();
  sessions.delete(interaction.guildId);
  logger.info("Stopped Zhenya counter session", { guildId: interaction.guildId });
  await interaction.reply("Счетчик остановлен, бот отключился от голосового канала.");
}

async function handleStatus(
  interaction: ChatInputCommandInteraction<"cached">
): Promise<void> {
  const session = sessions.get(interaction.guildId);
  const status = session?.getStatus();

  if (!status) {
    await interaction.reply({
      content: "Сессия не активна. Счетчик: 0. TTS-alert: нет.",
      flags: MessageFlags.Ephemeral
    });
    return;
  }

  await interaction.reply({
    content: [
      `Счетчик активен: ${status.active ? "да" : "нет"}`,
      `Текущее значение: ${status.count}`,
      `TTS-alert уже был: ${status.alertPlayed ? "да" : "нет"}`
    ].join("\n"),
    flags: MessageFlags.Ephemeral
  });
}

async function joinOrReuseSession(channel: VoiceBasedChannel): Promise<VoiceSession> {
  const existingSession = sessions.get(channel.guild.id);
  const existingConnection = getVoiceConnection(channel.guild.id);

  if (existingSession && existingConnection?.joinConfig.channelId === channel.id) {
    return existingSession;
  }

  existingSession?.destroy();
  const connection = joinVoiceChannel({
    channelId: channel.id,
    guildId: channel.guild.id,
    adapterCreator: channel.guild.voiceAdapterCreator as DiscordGatewayAdapterCreator,
    selfDeaf: false
  });

  connection.on("stateChange", (oldState, newState) => {
    logger.info("Voice connection state changed", {
      guildId: channel.guild.id,
      channelId: channel.id,
      from: oldState.status,
      to: newState.status
    });
  });
  connection.on("error", (error) => {
    logger.error("Voice connection error", {
      guildId: channel.guild.id,
      channelId: channel.id,
      error
    });
  });

  try {
    await entersState(connection, VoiceConnectionStatus.Ready, 45_000);
  } catch (error) {
    connection.destroy();
    throw new Error(
      `Voice connection timeout after 45 seconds. Check bot channel permissions, Discord voice region, and Windows firewall. Technical error: ${getErrorMessage(error)}`
    );
  }

  return new VoiceSession(connection);
}

function getMemberVoiceChannel(
  interaction: ChatInputCommandInteraction<"cached">
): VoiceBasedChannel | null {
  const member = interaction.member;
  if (!(member instanceof GuildMember)) {
    return null;
  }

  return member.voice.channel;
}

function getVoicePermissionError(channel: VoiceBasedChannel): string | null {
  const botMember = channel.guild.members.me;
  if (!botMember) {
    return "Не могу проверить права бота на сервере.";
  }

  const permissions = channel.permissionsFor(botMember);
  if (!permissions?.has(PermissionsBitField.Flags.ViewChannel)) {
    return "У бота нет права View Channel для этого голосового канала.";
  }

  if (!permissions.has(PermissionsBitField.Flags.Connect)) {
    return "У бота нет права Connect для этого голосового канала.";
  }

  if (!permissions.has(PermissionsBitField.Flags.Speak)) {
    return "У бота нет права Speak для этого голосового канала.";
  }

  return null;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}
