import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import path from "node:path";
import { Readable } from "node:stream";
import { MsEdgeTTS, OUTPUT_FORMAT } from "edge-tts-node";
import { config } from "./config.js";
import { logger } from "./logger.js";

type VoskResult = {
  text?: string;
  error?: string;
};

type PendingRecognition = {
  resolve: (text: string) => void;
  reject: (error: Error) => void;
};

export class LocalAudioService {
  private readonly worker: ChildProcessWithoutNullStreams;
  private readonly pending: PendingRecognition[] = [];
  private stdoutBuffer = "";

  constructor() {
    const workerPath = path.join(process.cwd(), "src", "voskWorker.py");
    this.worker = spawn(config.voskPython, [workerPath, config.voskModelPath], {
      stdio: ["pipe", "pipe", "pipe"]
    });

    this.worker.stdout.setEncoding("utf8");
    this.worker.stdout.on("data", (chunk: string) => {
      this.handleWorkerOutput(chunk);
    });
    this.worker.stderr.setEncoding("utf8");
    this.worker.stderr.on("data", (chunk: string) => {
      logger.warn("Vosk worker stderr", chunk.trim());
    });
    this.worker.on("exit", (code, signal) => {
      const error = new Error(`Vosk worker exited with code ${code} signal ${signal}`);
      while (this.pending.length > 0) {
        this.pending.shift()?.reject(error);
      }
    });
    this.worker.on("error", (error) => {
      while (this.pending.length > 0) {
        this.pending.shift()?.reject(error);
      }
    });
  }

  transcribeRussianSpeech(pcm16Mono16k: Buffer): Promise<string> {
    return new Promise((resolve, reject) => {
      if (!this.worker.stdin.writable) {
        reject(new Error("Vosk worker stdin is not writable"));
        return;
      }

      const header = Buffer.alloc(4);
      header.writeUInt32LE(pcm16Mono16k.length, 0);
      this.pending.push({ resolve, reject });
      this.worker.stdin.write(Buffer.concat([header, pcm16Mono16k]));
    });
  }

  async createLimitExceededTtsStream(): Promise<Readable> {
    const tts = new MsEdgeTTS();
    await tts.setMetadata(
      config.edgeTtsVoice,
      OUTPUT_FORMAT.WEBM_24KHZ_16BIT_MONO_OPUS
    );

    return tts.toStream("лимит превышен");
  }

  dispose(): void {
    this.worker.kill();
  }

  private handleWorkerOutput(chunk: string): void {
    this.stdoutBuffer += chunk;

    while (true) {
      const newlineIndex = this.stdoutBuffer.indexOf("\n");
      if (newlineIndex === -1) {
        return;
      }

      const line = this.stdoutBuffer.slice(0, newlineIndex).trim();
      this.stdoutBuffer = this.stdoutBuffer.slice(newlineIndex + 1);

      if (!line) {
        continue;
      }

      const pending = this.pending.shift();
      if (!pending) {
        logger.warn("Unexpected Vosk worker output", line);
        continue;
      }

      try {
        const result = JSON.parse(line) as VoskResult;
        if (result.error) {
          pending.reject(new Error(result.error));
        } else {
          pending.resolve((result.text ?? "").trim());
        }
      } catch (error) {
        pending.reject(error instanceof Error ? error : new Error(String(error)));
      }
    }
  }
}
