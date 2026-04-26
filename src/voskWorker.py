import json
import struct
import sys

from vosk import KaldiRecognizer, Model, SetLogLevel


def read_exact(size):
    data = bytearray()
    while len(data) < size:
        chunk = sys.stdin.buffer.read(size - len(data))
        if not chunk:
            return None
        data.extend(chunk)
    return bytes(data)


def main():
    if len(sys.argv) < 2:
        print(json.dumps({"error": "Missing Vosk model path"}), flush=True)
        return 1

    SetLogLevel(-1)
    model = Model(sys.argv[1])

    while True:
        header = read_exact(4)
        if header is None:
            return 0

        (length,) = struct.unpack("<I", header)
        pcm = read_exact(length)
        if pcm is None:
            return 0

        recognizer = KaldiRecognizer(model, 16000)
        recognizer.AcceptWaveform(pcm)
        result = json.loads(recognizer.FinalResult())
        print(json.dumps({"text": result.get("text", "")}, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    raise SystemExit(main())
