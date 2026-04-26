# Zhenya Voice Counter Discord Bot

Discord-бот подключается к голосовому каналу, слушает речь участников, распознает русскую речь локально через Vosk, считает обращения к имени `Женя` и после превышения лимита в 20 упоминаний произносит в голосовой канал: `лимит превышен`.

## Важные ограничения

- Это официальный Discord-бот, не self-bot и не автоматизация пользовательского аккаунта.
- Бот явно виден в голосовом канале.
- Команда запуска отправляет в текстовый канал уведомление о том, что бот слушает голосовой канал.
- Входное аудио не сохраняется на диск. Фрагменты речи держатся в памяти только до распознавания.
- OpenAI API key не нужен.
- Для STT нужна скачанная русская модель Vosk.
- Для TTS используется Edge TTS. API key не нужен, но для синтеза речи обычно нужен интернет.
- Прием аудио из голосового канала через `@discordjs/voice` работает через receiver API. Это практичный вариант для MVP, но у Discord нет такого же стабильного официального high-level API для voice receive, как для voice playback. Если receiver окажется нестабилен в вашем окружении, самый надежный обходной путь: оставить Discord-бота для команд и TTS, а запись/распознавание вынести в отдельный voice gateway/recording-сервис с явным согласием участников.

## Команды

- `/join` - подключить бота к голосовому каналу пользователя.
- `/start-zhenya-counter` - начать новую сессию подсчета.
- `/stop-zhenya-counter` - остановить сессию и отключить бота.
- `/status` - показать состояние сессии, счетчик и TTS-alert.

Считаются формы:

- `женя`
- `жень`
- `женек`
- `женёк`

Регистр не важен.

## Создание Discord application

1. Откройте Discord Developer Portal.
2. Создайте Application.
3. На вкладке Bot создайте bot user.
4. Скопируйте bot token в `.env`.
5. В OAuth2 URL Generator выберите scopes:
   - `bot`
   - `applications.commands`
6. В Bot Permissions выберите:
   - `Connect`
   - `Speak`
   - `Use Voice Activity`
   - `Send Messages`
   - `View Channels`
7. Пригласите бота на сервер по сгенерированной ссылке.

## Intents

В коде используются:

- `Guilds`
- `GuildVoiceStates`
- `GuildMessages`

Для текущей реализации privileged message content intent не нужен.

## Установка зависимостей

```bash
npm install
```

На Windows, если PowerShell блокирует `npm.ps1`, используйте:

```powershell
npm.cmd install
```

Python-зависимости для локального распознавания:

```powershell
python -m pip install -r requirements.txt
```

Если команда `python` не найдена, попробуйте:

```powershell
py -m pip install -r requirements.txt
```

## Модель Vosk

Скачайте русскую модель Vosk. Для MVP подойдет маленькая модель:

- `vosk-model-small-ru-0.22`

В PowerShell из папки проекта:

```powershell
mkdir models
Invoke-WebRequest -Uri "https://alphacephei.com/vosk/models/vosk-model-small-ru-0.22.zip" -OutFile ".\models\vosk-model-small-ru-0.22.zip"
Expand-Archive ".\models\vosk-model-small-ru-0.22.zip" -DestinationPath ".\models"
```

После распаковки должен получиться путь:

```text
.\models\vosk-model-small-ru-0.22
```

## Настройка

Скопируйте пример env-файла:

```bash
cp .env.example .env
```

Заполните:

```env
DISCORD_TOKEN=your_discord_bot_token
DISCORD_CLIENT_ID=your_discord_application_client_id
DISCORD_GUILD_ID=your_test_guild_id

VOSK_MODEL_PATH=./models/vosk-model-small-ru-0.22
VOSK_PYTHON=python
EDGE_TTS_VOICE=ru-RU-SvetlanaNeural
```

`DISCORD_GUILD_ID` опционален, но для разработки лучше указать его: guild-команды появляются почти сразу, глобальные команды могут распространяться дольше.

## Регистрация slash-команд

```bash
npm run register:commands
```

## Запуск

Режим разработки:

```bash
npm run dev
```

Production-сборка:

```bash
npm run build
npm start
```

## Как пользоваться

1. Зайдите в голосовой канал.
2. Выполните `/join`.
3. Выполните `/start-zhenya-counter`.
4. Говорите в голосовом канале.
5. Проверьте состояние через `/status`.
6. Остановите через `/stop-zhenya-counter`.

Когда общий счетчик текущей сессии станет больше `20`, бот один раз произнесет `лимит превышен`.

## Примечания по распознаванию

Каждый speaking-фрагмент отдельного пользователя декодируется из Opus в PCM, приводится к 16 kHz mono PCM в памяти и передается в Python-worker с Vosk. Worker держит модель загруженной и возвращает распознанный текст обратно в Node.js. Одновременная речь обрабатывается по `userId`, насколько это позволяет receiver Discord voice.

TTS генерируется через Edge TTS в WebM/Opus и передается в Discord voice без локального FFmpeg.
