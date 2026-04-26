#!/usr/bin/env bash
set -Eeuo pipefail

cd "$(dirname "$0")"

if [[ ! -f ".env" ]]; then
  echo "Missing .env file. Create it from .env.example and fill Discord/Vosk settings."
  exit 1
fi

set -a
# shellcheck disable=SC1091
source .env
set +a

MODEL_NAME="vosk-model-small-ru-0.22"
MODEL_DIR="${VOSK_MODEL_PATH:-./models/$MODEL_NAME}"
PYTHON_BIN="${VOSK_PYTHON:-python3}"
VENV_DIR=".venv"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is not installed. Install Node.js 20+ first."
  echo "Ubuntu example: curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs"
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "npm is not installed. Install Node.js with npm first."
  exit 1
fi

if ! command -v "$PYTHON_BIN" >/dev/null 2>&1; then
  echo "Python is not installed or VOSK_PYTHON points to a missing executable: $PYTHON_BIN"
  echo "Ubuntu example: sudo apt-get install -y python3 python3-venv python3-pip"
  exit 1
fi

echo "Installing Node dependencies..."
npm install --no-package-lock

echo "Preparing Python virtual environment..."
if [[ ! -d "$VENV_DIR" ]]; then
  "$PYTHON_BIN" -m venv "$VENV_DIR"
fi

# shellcheck disable=SC1091
source "$VENV_DIR/bin/activate"
python -m pip install --upgrade pip
python -m pip install -r requirements.txt

if [[ ! -d "$MODEL_DIR" ]]; then
  echo "Downloading Vosk Russian model..."
  mkdir -p models
  TMP_ZIP="models/$MODEL_NAME.zip"

  if command -v curl >/dev/null 2>&1; then
    curl -L "https://alphacephei.com/vosk/models/$MODEL_NAME.zip" -o "$TMP_ZIP"
  elif command -v wget >/dev/null 2>&1; then
    wget -O "$TMP_ZIP" "https://alphacephei.com/vosk/models/$MODEL_NAME.zip"
  else
    echo "Need curl or wget to download the Vosk model."
    exit 1
  fi

  python -m zipfile -e "$TMP_ZIP" models
  rm -f "$TMP_ZIP"
fi

export VOSK_PYTHON="$PWD/$VENV_DIR/bin/python"

echo "Registering Discord slash commands..."
npm run register:commands

echo "Starting bot..."
exec npm run dev
