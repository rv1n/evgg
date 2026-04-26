import {
  AudioPlayerStatus,
  EndBehaviorType,
  StreamType,
  VoiceConnection,
  createAudioPlayer,
  createAudioResource
} from "@discordjs/voice";
import { once } from "node:events";
import { Readable } from "node:stream";
import prism from "prism-media";
import { discordPcmToVoskPcm } from "./audioFormat.js";
import { LocalAudioService } from "./localAudio.js";
import { logger } from "./logger.js";
import { countZhenyaMentions } from "./textCounter.js";

type SpeakingStartHandler = (userId: string) => void;

const SAMPLE_RATE = 48_000;
const CHANNELS = 2;
const BYTES_PER_SECOND = SAMPLE_RATE * CHANNELS * 2;
const MIN_AUDIO_BYTES = Math.floor(BYTES_PER_SECOND * 0.35);

export class VoiceSession {
  private readonly player = createAudioPlayer();
  private readonly audio = new LocalAudioService();
  private active = false;
  private count = 0;
  private alertPlayed = false;
  private readonly processingUsers = new Set<string>();
  private readonly onSpeakingStart: SpeakingStartHandler;

  constructor(private readonly connection: VoiceConnection) {
    this.connection.subscribe(this.player);
    this.onSpeakingStart = (userId) => {
      void this.handleSpeakingStart(userId);
    };
  }

  start(): void {
    this.stopListeningOnly();
    this.active = true;
    this.count = 0;
    this.alertPlayed = false;
    this.connection.receiver.speaking.on("start", this.onSpeakingStart);
    logger.info("Started Zhenya counter session", {
      guildId: this.connection.joinConfig.guildId,
      channelId: this.connection.joinConfig.channelId
    });
  }

  stop(): void {
    this.stopListeningOnly();
    this.count = 0;
    this.alertPlayed = false;
    this.processingUsers.clear();
  }

  destroy(): void {
    this.stop();
    this.audio.dispose();
    this.connection.destroy();
  }

  getStatus() {
    return {
      active: this.active,
      count: this.count,
      alertPlayed: this.alertPlayed
    };
  }

  private stopListeningOnly(): void {
    this.active = false;
    this.connection.receiver.speaking.off("start", this.onSpeakingStart);
  }

  private async handleSpeakingStart(userId: string): Promise<void> {
    if (!this.active || this.processingUsers.has(userId)) {
      return;
    }

    this.processingUsers.add(userId);
    try {
      const opusStream = this.connection.receiver.subscribe(userId, {
        end: {
          behavior: EndBehaviorType.AfterSilence,
          duration: 1_000
        }
      });
      const decoder = new prism.opus.Decoder({
        rate: SAMPLE_RATE,
        channels: CHANNELS,
        frameSize: 960
      });
      const pcm = await collectStream(opusStream.pipe(decoder));

      if (!this.active || pcm.length < MIN_AUDIO_BYTES) {
        return;
      }

      const voskPcm = discordPcmToVoskPcm(pcm);
      const text = await this.audio.transcribeRussianSpeech(voskPcm);

      if (!text) {
        return;
      }

      logger.info("Recognized speech", { userId, text });
      const mentions = countZhenyaMentions(text);
      if (mentions === 0) {
        return;
      }

      this.count += mentions;
      logger.info("Found Zhenya mentions", {
        userId,
        mentions,
        total: this.count
      });

      if (this.count > 20 && !this.alertPlayed) {
        this.alertPlayed = true;
        logger.info("Zhenya limit exceeded, playing TTS alert", {
          total: this.count
        });
        await this.playLimitAlert();
      }
    } catch (error) {
      logger.error("Failed to process voice fragment", { userId, error });
    } finally {
      this.processingUsers.delete(userId);
    }
  }

  private async playLimitAlert(): Promise<void> {
    try {
      const tts = await this.audio.createLimitExceededTtsStream();
      const resource = createAudioResource(tts, {
        inputType: StreamType.WebmOpus
      });

      this.player.play(resource);
      await Promise.race([
        once(this.player, AudioPlayerStatus.Idle),
        once(this.player, "error").then(([error]) => {
          throw error;
        })
      ]);
    } catch (error) {
      logger.error("Failed to play TTS alert", error);
    }
  }
}

async function collectStream(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];

  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  return Buffer.concat(chunks);
}
