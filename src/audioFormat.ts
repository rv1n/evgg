const DISCORD_SAMPLE_RATE = 48_000;
const VOSK_SAMPLE_RATE = 16_000;
const DISCORD_CHANNELS = 2;
const BYTES_PER_SAMPLE = 2;

export function discordPcmToVoskPcm(discordPcm: Buffer): Buffer {
  const inputFrameSize = DISCORD_CHANNELS * BYTES_PER_SAMPLE;
  const inputFrameCount = Math.floor(discordPcm.length / inputFrameSize);
  const downsampleRatio = DISCORD_SAMPLE_RATE / VOSK_SAMPLE_RATE;
  const outputSampleCount = Math.floor(inputFrameCount / downsampleRatio);
  const output = Buffer.alloc(outputSampleCount * BYTES_PER_SAMPLE);
  let outputOffset = 0;

  for (let outputIndex = 0; outputIndex < outputSampleCount; outputIndex += 1) {
    const inputFrame = Math.floor(outputIndex * downsampleRatio);
    const inputOffset = inputFrame * inputFrameSize;
    const left = discordPcm.readInt16LE(inputOffset);
    const right = discordPcm.readInt16LE(inputOffset + BYTES_PER_SAMPLE);
    const mono = Math.trunc((left + right) / 2);
    output.writeInt16LE(mono, outputOffset);
    outputOffset += BYTES_PER_SAMPLE;
  }

  return output;
}
