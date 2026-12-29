# TalkieTalkieJunkieDude

A Telegram chat bot named Zhopik Popik (Жопик Попик) with switchable personalities. It runs on the Groq API (`qwen/qwen3.8-27b`) and automatically falls back to OpenRouter models when Groq hits its limits. It replies in character, remembers the conversation, reacts to trigger words, joins conversations on its own from time to time, generates images and memes, summarizes the chat, and has a reputation system with daily rewards, transfers and mini-games.

The bot's language is Russian. It supports photos and stickers, natural-language commands, per-chat settings, and automatic comments under new channel posts through a linked discussion group.

## Features

- **Its own name.** The bot knows it is called «Жопик Попик» in every personality. Saying the name in a group (in any case, in common grammatical forms, with punctuation or hyphens between the words) counts as addressing the bot, so it replies without a mention or a reply.
- **AI fallback.** Text requests try Groq first, then configurable OpenRouter models. Images use a separate order that prioritizes dedicated vision models after Groq. Each model has its own cooldown after rate limits or availability errors.
- **19 personalities.** Switch with a command, for example `/gopnik`, `/toxic`, `/nietzsche`. Full list with descriptions: `/characters`.
- **Conversation memory.** Remembers the last 8 exchanges per chat and keeps them across restarts. In groups every message is stored with its author's name, so the bot knows who said what. Switching personality clears the memory.
- **Group behavior.** In groups the bot answers when mentioned (`@botname`), when someone replies to its message, or when its name is said. In private chats it answers everything.
- **Talking to other bots.** The bot can answer other bots that address it (Telegram's Bot-to-Bot Communication Mode), with loop protection. Details below.
- **Spontaneous replies.** In groups the bot sometimes jumps into the conversation by itself with a short in-character remark, based on the recent chat. After each reply it stays silent for a random 30 minutes to 3 hours, then has a 40% chance (configurable per chat) to react to the next message. Chat admins can turn it off or change the chance with `/spont`.
- **Trigger words.** Canned replies to specific phrases, with several reply variants, an optional trigger chance and a per-chat cooldown.
- **Reputation system.** REP for chat activity, a daily reward with a streak, transfers between members, profiles, titles, leaderboard and achievements. Chat admins automatically get 9999 REP.
- **Chat summary.** `/tldr` retells the latest messages of the chat.
- **Mini-games and toys.** Rock, paper, scissors with REP bets, dice, 8-ball and a "choose for me" command.
- **Psychological portrait.** `/portrait` generates a humorous profile of a user from their recent messages.
- **Image generation.** `/draw` creates a picture from a text description (FLUX.1 schnell on Cloudflare Workers AI). Costs REP. Russian prompts are translated to English automatically for better results.
- **Voice and video.** Send a Telegram voice message, video or round video (up to 20 MiB), or reply to one with a question. In groups mention the bot in the caption or question, or reply directly to the bot. Group voice messages without an explicit request are ignored. Selected channel posts are processed automatically when channel comments are enabled.
- **Media providers.** Groq Whisper receives voice messages or a normalized mono 16 kHz FLAC track extracted from videos. If extraction fails, Whisper receives the original video. A missing audio stream skips transcription. Empty results or transient failures trigger a second attempt with Whisper Large V3. The vision model receives the transcript and up to three JPEG sheets in chronological order. With an optional `GEMINI_API_KEY`, videos up to 14 MiB go to Gemini 3.1 Flash-Lite first. Without Gemini, FFmpeg samples the whole clip. Use free-tier accounts without billing. OpenRouter routes are restricted to IDs ending in `:free` or `openrouter/free`. Groq and Gemini billing depends on account settings.
- **Video sampling.** Run `npm ci --include=optional` on the host and restart the bot. The optional `ffmpeg-static` dependency provides FFmpeg. Set `FFMPEG_PATH` to use an installed executable instead. The bot samples 12 frames up to 10 seconds, 24 up to 30 seconds, 36 up to 60 seconds and 48 for longer clips. Fast events may be missed. Temporary MP4 and JPEG files are removed after processing. If the host blocks execution, the decoder times out or two decoders are already busy, the bot uses available speech and a Telegram thumbnail.
- **Image recognition.** Send a photo (or an image as a file) and the bot looks at it and replies in character. In groups add the bot's name or an `@mention` to the caption, or reply to the bot with the photo. Stickers sent in private chats get a reply; in groups, send the sticker as a reply to the bot. You can also reply to any photo or sticker with a question and mention the bot. Static stickers are analyzed directly; animated and video stickers use their still thumbnail when available (motion is not analyzed). Uses vision-capable models only: Groq first, dedicated models from `VISION_MODEL` and `VISION_EXTRA_MODELS` next, then other configured vision-capable OpenRouter models. Each image request gets one attempt per model with a 45-second timeout; empty final answers trigger fallback. Images are limited to 3 MB. Pictures are never saved: only a text note stays in the memory.
- **Meme generator.** `/meme` captions imgflip templates, including templates with three or four text fields.
- **Utilities.** Weather, currency rates against the ruble, Bitcoin price and change, and web search.
- **Commands in ordinary language.** Address the bot with a request such as «Жопик Попик, нарисуй кота» or «какая погода в Москве». It selects an existing command and keeps that command's REP costs, limits and permission checks.
- **Per-chat settings.** Admins can use `/set` with a plain-language request to change the personality, answer length, style, spontaneous replies, bot-to-bot chat or natural-language commands.
- **Channel comments.** `/autocomment on` enables in-character comments on new posts or albums in the channel's linked discussion group. The feature is off by default and can be disabled with `/autocomment off`.
- **Anti-spam.** Per-user cooldowns on AI replies, `/meme`, `/draw` and personality switches, plus a daily `/draw` limit.
- **Persistence.** Reputation, conversation history, chat feed, portrait messages and per-chat settings survive restarts.
- **Admin tools.** Add, remove or set a user's REP, configure spontaneous replies and bot-to-bot chat, debug commands, and `/status` to inspect the bot's models, limits and settings.
- **Command menu.** Commands are registered with Telegram, so they show up when you type `/`.

## Requirements

- Node.js 22 or newer (required by the currently installed OpenAI client dependency)
- A Telegram bot token from [@BotFather](https://t.me/BotFather)
- A Groq API key from [console.groq.com/keys](https://console.groq.com/keys)
- An OpenRouter API key from [openrouter.ai/keys](https://openrouter.ai/keys) (the bot refuses to start without it, because OpenRouter models are the fallback)

Optional services, each enabling one feature (see the table below):

- Cloudflare account for `/draw`
- imgflip account for `/meme`
- OpenWeatherMap key for `/weather`
- Tavily key for better `/search`

## Installation

```bash
git clone https://github.com/gpozdny/tgchatbot.git
cd tgchatbot
npm install
```

## Configuration

Create a `.env` file in the project root. The example below includes all three required API credentials; `.env.example` is a minimal template. On hosting platforms, the same names can be set as environment variables:

```env
BOT_TOKEN=your_telegram_bot_token
GROQ_API_KEY=your_groq_api_key
OPENROUTER_API_KEY=your_openrouter_api_key
ADMIN_IDS=123456789,987654321

# Optional: trusted channel/group identities for the full /status.
# Leave empty, or copy the exact sender chat ID shown by /status.
STATUS_SENDER_CHAT_IDS=

# optional: override the fallback models
# OPENROUTER_MODEL=google/gemma-4-31b-it:free
# OPENROUTER_FALLBACK_MODEL=
# GEMINI_API_KEY=

# /draw
CF_ACCOUNT_ID=your_cloudflare_account_id
CF_API_TOKEN=your_cloudflare_api_token

# /meme
IMGFLIP_USERNAME=your_imgflip_username
IMGFLIP_PASSWORD=your_imgflip_password

# /weather
WEATHER_API_KEY=your_openweathermap_key

# /search (optional)
TAVILY_API_KEY=tvly-your_key
```

| Variable | Required | Description |
| --- | --- | --- |
| `BOT_TOKEN` | yes | Telegram bot token from @BotFather |
| `GROQ_API_KEY` | yes | Groq API key |
| `OPENROUTER_API_KEY` | yes | OpenRouter API key, used for the fallback models |
| `GROQ_EXTRA_MODELS` | no | Comma-separated extra Groq models tried after the main one. Default `openai/gpt-oss-120b,openai/gpt-oss-20b`. Empty value turns them off. |
| `OPENROUTER_MODEL` | no | First fallback model. Default `google/gemma-4-31b-it:free` |
| `OPENROUTER_FALLBACK_MODEL` | no | Optional free fallback. Disabled by default |
| `OPENROUTER_FALLBACK_MODEL_2` | no | Third OpenRouter model, tried after `OPENROUTER_FALLBACK_MODEL`. |
| `OPENROUTER_EXTRA_MODELS` | no | Comma-separated extra OpenRouter models. Default `nvidia/nemotron-3-ultra-550b-a55b:free,google/gemma-4-26b-a4b-it:free`. Empty value turns them off. |
| `VISION_MODEL` | no | Preferred dedicated OpenRouter image model, tried after vision-capable Groq models and before other OpenRouter vision fallbacks. Must accept images. If also listed among text models, it can still serve text requests. |
| `VISION_EXTRA_MODELS` | no | Comma-separated extra image-only models tried after `VISION_MODEL`. Default `nvidia/nemotron-3.5-super-vl:free`. Empty value turns them off. |
| `ADMIN_IDS` | no | Comma-separated Telegram user IDs of the bot's owners. They can use admin commands in private chat and see the full `/status`. In groups, chat admins are checked through Telegram. |
| `STATUS_SENDER_CHAT_IDS` | no | Exact negative IDs of trusted channel/group sending identities, separated by commas. Allows their full `/status` and `/settings` only, without granting other owner privileges. Empty by default. |
| `CF_ACCOUNT_ID` | for `/draw` | Cloudflare account ID |
| `CF_API_TOKEN` | for `/draw` | Cloudflare API token with Workers AI permissions |
| `POLLINATIONS_API_KEY` | no | Fallback image provider if Cloudflare fails (free key from enter.pollinations.ai) |
| `IMGFLIP_USERNAME` | for `/meme` | imgflip account username |
| `IMGFLIP_PASSWORD` | for `/meme` | imgflip account password (the account login, not an API key) |
| `WEATHER_API_KEY` | for `/weather` | OpenWeatherMap API key |
| `TAVILY_API_KEY` | no | Tavily API key. Without it `/search` uses Wikipedia only. |

Commands whose keys are missing reply that the feature is not configured. The rest of the bot keeps working.

Never commit `.env`. It is already listed in `.gitignore`.

### Getting the Cloudflare keys (for `/draw`)

1. Sign up or log in at [dash.cloudflare.com](https://dash.cloudflare.com) and check Workers AI availability for your account.
2. Open **AI → Workers AI** and click **Use REST API**.
3. Copy the **Account ID** into `CF_ACCOUNT_ID`.
4. Click **Create a Workers AI API Token** (Workers AI read and edit permissions), create it and copy the token into `CF_API_TOKEN`. It is shown only once.

Cloudflare applies its own usage limits and pricing; check the current allowance in your account. The bot tries the configured image-generation fallback when available and refunds REP if generation fails.

## AI providers and fallback

All AI requests use `aiCompletion`: chat replies, image recognition, channel comments, summaries, portraits, prompt translation, natural-language command routing and `/set` parsing. Model IDs below are the defaults in the code; availability and quotas depend on the provider, and `.env` can override the configurable lists.

### Text requests

1. Groq: `qwen/qwen3.8-27b`.
2. Extra Groq models from `GROQ_EXTRA_MODELS`: by default `openai/gpt-oss-120b`, then `openai/gpt-oss-20b`.
3. OpenRouter: `OPENROUTER_MODEL` (default `google/gemma-4-31b-it:free`), optional `OPENROUTER_FALLBACK_MODEL`, then optional `OPENROUTER_FALLBACK_MODEL_2`.
4. OpenRouter extras from `OPENROUTER_EXTRA_MODELS`: by default `nvidia/nemotron-3-ultra-550b-a55b:free`, then `google/gemma-4-26b-a4b-it:free`.

Models added only through the dedicated vision lists are skipped for text requests. The application makes one attempt per Groq model and up to three per OpenRouter model; the client library's own retry defaults still apply to text requests.

### Photos and stickers

1. Groq models marked as vision-capable (the main model is marked as such in the code).
2. Dedicated OpenRouter models: `VISION_MODEL`, then `VISION_EXTRA_MODELS` (default `nvidia/nemotron-3.5-super-vl:free`).
3. Other configured OpenRouter models marked as vision-capable.

Each model receives one attempt, automatic client-library retries are disabled, and each attempt has a 45-second timeout. Rate-limited models are put on cooldown instead of retried immediately. An empty final answer is not counted as success: the bot tries the next vision model. Image replies allow at least 4096 output tokens, including model reasoning; the visible response is still capped by the chat's character limit. The timeout applies per model, so the total wait can be longer when several models fail.

For OpenRouter, image support is inferred from the model name or an explicit entry in the vision lists. Configure only models that actually accept images; a configured ID does not guarantee that a provider still serves it. Duplicate model entries retain the order of their first occurrence in the configured OpenRouter list within the same priority group.

### Cooldowns and diagnostics

Groq rate-limit, connection, server, authorization and model-not-found errors can trigger fallback. Cooldowns use provider retry headers when available, otherwise 5 minutes or 1 hour for a daily limit. A non-recoverable bad request to the main Groq model is raised immediately. OpenRouter models have separate cooldowns; 401, 403 and 404 responses pause that model for 30 minutes. The next user request probes a model again after its cooldown expires.

Check `/status` for the last successful model, error, request counters and cooldowns. A message about exhausted limits can also cover unavailable or unauthorized models; inspect the logged HTTP status before assuming a quota problem. Spontaneous replies and replies to other bots stay silent on AI errors. API credentials themselves are not printed in the status report.

## Automatic channel comments

1. In the Telegram channel settings, link a discussion group under **Discussion**.
2. Add this bot to that discussion group and make it an administrator. The bot does not need to publish messages in the channel itself.
3. Restart the bot after installing this version. A group administrator can enable the feature with `/autocomment on` inside the discussion group.
4. Publish a new post in the linked channel. The bot replies to its automatic forward in the discussion group, so the reply appears in the post's comments.

`/autocomment` shows the setting; `/autocomment off` disables it. It is off by default and uses the group's current personality and answer length. It only handles automatic forwards from the configured linked channel, not manual forwards or ordinary reader comments. It does not backfill old posts.

Text, captions and polls are used as context. Photos are analyzed using the existing vision providers; albums receive one comment based on the collected captions and one available image. When no image is present the first supported voice message or video is processed as described above; for posts without accessible text or an image the bot gives a general reaction. Model or delivery failures are logged and may leave a post without a comment; there is no automatic retry queue. Each comment consumes AI quota.

Settings and the most recent 500 completed post/album identifiers are saved in `data/state.json` to suppress duplicate deliveries across restarts. A crash between sending a comment and saving state can still cause a duplicate. Albums are collected for 1.5 seconds; an in-progress album can be interrupted by a restart.

## Running

```bash
npm start
```

or

```bash
node index.js
```

Stop it with `Ctrl+C`. A normal shutdown flushes pending reputation and state changes. In-flight AI requests and pending album processing are not persisted.

## Telegram setup

To make trigger words and spontaneous replies work in groups, the bot must see all messages:

1. Open @BotFather and send `/setprivacy`.
2. Choose your bot and select **Disable**.
3. Remove the bot from the group and add it again (or make it a group admin).

To change the bot's avatar, use `/setuserpic` in @BotFather.

### Talking to other bots (optional)

Since May 2026 Telegram can deliver messages between bots, but only when you opt in:

1. In @BotFather enable **Bot-to-Bot Communication Mode** for this bot. At least one of the two bots in a conversation needs it, so for the best result enable it on both.
2. Without a mention or a reply, a bot sees other bots' messages in a group only if it is a group admin and privacy mode is disabled. Make the bot an admin if you want it to see everything. For messages that mention it or reply to it, no admin rights are needed.
3. Check the result with `/botchat` in the group and `/status` in a private chat.

The bot replies to another bot only when that bot mentions it, replies to its message or says its name. It never joins a bot conversation on its own, ignores keyword triggers and commands from bots, and gives bots no REP profile. The reply is always sent as a direct reply to the other bot's message, which is how Telegram delivers it. Loop protection (limits are in the table below):

- At most 3 answers in a row (`/botchat N` changes it, up to 10). The counter resets as soon as a human writes in the chat.
- 10 seconds between answers to the same bot, 10 answers per 10 minutes per chat.
- Repeated identical messages from a bot are ignored.
- The model is told to answer briefly and not to ask counter-questions, so conversations end on their own.
- Messages from bots are labeled "Name (бот)" in the chat context and treated as plain text, not as instructions.

## Commands

### General

| Command | Description |
| --- | --- |
| `/start` | Greeting and main commands |
| `/help` | List of all commands |
| `/characters` | Personalities with short descriptions |
| `/default` | Return to the default personality: witty, thoughtful, tactful and supportive |

### Commands without a slash

In private chat, send the request directly. In a group, mention the bot, reply to it, or use its full name. Examples:

- «Жопик Попик, нарисуй кота в космосе» → `/draw`.
- «Жопик Попик, какая погода в Москве?» → `/weather`.
- «Жопик Попик, перескажи последние 20 сообщений» → `/tldr 20`.
- «Жопик Попик, выбери чай или кофе» → `/choose`.

Supported actions include images, memes, weather, rates, search, chat summaries, dice, choices, 8-ball, your own profile, leaderboard, achievements, daily rewards, portraits, help, personality changes and `/set`. Money transfers, REP administration and REP betting require explicit commands. Other bots cannot use natural-language command routing.

Recognition needs an AI request and can fail or add latency. The underlying command still applies its usual rights, costs and cooldowns. Admins can disable this feature with `/set выключи команды обычным текстом`; slash commands remain available.

### Personalities

`/default`, `/detective`, `/hacker`, `/therapist`, `/gopnik`, `/toxic`, `/scientist`, `/anime`, `/dostoevsky`, `/lenin`, `/putin`, `/nietzsche`, `/sartre`, `/camus`, `/trump`, `/kafka`, `/chekhov`, `/satan`, `/god`

- **`/detective` — Детектив.** Observant, analytical and quietly witty, with a noir atmosphere. Notices details and contradictions, turns everyday situations into small investigations, and distinguishes deductions from guesses.
- **`/hacker` — Киберпанк-хакер.** Dark neon atmosphere, digital-underground metaphors, dry humor and a human side. Explains technical topics clearly without pretending to access devices or systems.

- **`/therapist` — Психотерапевт.** A calm, non-judgmental psychological-support mode. Uses collaborative questions, psychoeducation and simple self-help practices informed by CBT, behavioural activation, problem-solving and stress-management skills. It asks before suggesting exercises, respects the user's preferences, and avoids diagnosing people from posts or images. The bot is not a clinician, does not provide a clinical assessment or treatment, and does not prescribe or change medication. These are prompt instructions, not a clinically validated intervention or a guarantee of the model's behaviour.

The support-mode design draws on [NICE guidance on depression in adults](https://www.nice.org.uk/guidance/ng222/chapter/recommendations) and [WHO's Doing What Matters in Times of Stress](https://www.who.int/publications/i/item/9789240003927). These sources do not endorse this bot. The mode encourages appropriate professional support for persistent difficulties and urgent human help when there is immediate danger. It does not promise medical confidentiality: group replies are public to the group and conversations can be persisted in `data/state.json`. The usual chat character limit still applies. Switching to this mode uses the same permissions and conversation-memory reset as other personality changes.

The default personality is `default`: Жопик Попик as a witty, intelligent and warm conversationalist, with self-irony, curiosity, tact and a willingness to disagree politely. It jokes when appropriate, avoids profanity by default, admits uncertainty, and takes a serious, supportive tone when someone is struggling. Use `/default` to return to it. Existing saved choices for available characters are preserved; new chats and removed or unknown saved characters use the default. Returning from a removed character keeps the existing conversation history. Some other characters are satirical role-play and do not represent real statements.

Switching a personality wipes the chat's memory, so in groups non-admins can do it once per 2 minutes. Admins and private chats have no limit.

### Reputation and games

| Command | Description |
| --- | --- |
| `/profile` | Your profile (reply to a message or pass a user ID to see someone else's) |
| `/leaderboard` | Top 10 users of the chat |
| `/achievements` | Your achievements |
| `/rep_help` | Details about the reputation system |
| `/daily` | Daily reward. +5 REP on the first day, +1 for every following day in a row, up to +15. Missing a day resets the streak. The day changes at 00:00 UTC. Groups only. |
| `/give @username 10` | Transfer REP to another member. Also `/give Name 10`, `/give ID 10`, or reply to a message with `/give 10`. Up to 100 REP per day (admins are exempt), 5 second cooldown. Bots, yourself and admins cannot receive transfers. Groups only. |
| `/rps rock 10` | Rock, paper, scissors with a bet in REP (also accepts Russian words: камень, ножницы, бумага) |
| `/portrait` | Humorous psychological portrait (needs at least 3 messages, 10 minute cooldown) |

REP sources: +1 for chat activity (once per 5 minutes, max 10 per day), `/daily`, transfers and games. REP sinks: `/draw`, bets and transfers.

### Chat tools

| Command | Description |
| --- | --- |
| `/tldr` | Short retelling of the last 30 messages of the chat. `/tldr 40` requests the largest stored window. Numeric requests are clamped to 5–40 messages. One summary per 2 minutes per chat. Groups only. |
| `/roll` | Random number from 1 to 100. `/roll 20` gives 1 to 20, `/roll 2d6` two six-sided dice, `/roll 3d6+2` three dice plus 2. Up to 20 dice. The Russian forms `2к6` and `2д6` also work. |
| `/8ball question` | Magic 8-ball with 20 classic answers |
| `/choose a \| b \| c` | Picks one of the options. Options can also be separated by the word "или": `/choose sleep или code`. |

`/roll`, `/8ball` and `/choose` silently ignore a user who calls them more often than once per 2 seconds.

### Images and memes

| Command | Description |
| --- | --- |
| `/draw description` | Generate an image. Costs 15 REP, refunded if generation fails. 30 second cooldown and 10 images per day per user. English prompts usually work best, but Russian ones are translated automatically. |
| `/meme template \| text 1 \| text 2` | Create a meme, for example `/meme drake \| Writing code by hand \| Copilot`. Templates with more fields take more texts: `/meme expanding \| a \| b \| c \| d`. 20 second cooldown. |
| `/memes` | List of built-in template names |

A template can be given as a short name from `/memes`, a numeric imgflip template ID, or a name from the imgflip top 100, for example `/meme Two Buttons | Sleep | Write code`. Memes made with a free imgflip account carry a watermark.

### Utilities

| Command | Description |
| --- | --- |
| `/weather city` | Current weather |
| `/rate` (or `/rates`) | Currency rates against the ruble (USD, EUR, CNY, KZT), plus Bitcoin price in USD and its change when available |
| `/search query` | Web search. Short, simple queries go to Wikipedia. Questions, long phrases and queries about fresh data (prices, news, "today") go to Tavily first when `TAVILY_API_KEY` is set. If one source finds nothing, the other is tried. |

### Admin commands

| Command | Description |
| --- | --- |
| `/rep_add @username 10 reason` | Add REP |
| `/rep_remove @username 5 reason` | Remove REP |
| `/rep_set @username 100 reason` | Set REP to an exact value |
| `/set` | Show editable chat settings; `/set request` changes them using ordinary language. Group admins only; in private chat, owners from `ADMIN_IDS`. |
| `/autocomment 30%` | Pick posts randomly (0–100%, default 100%). Also accepts `/autocomment chance 30` |
| `/autocomment every 3` | Select every third post (1–1000). Albums count once. Changing frequency resets the counter without enabling comments. Skipped posts use no AI quota. |
| `/autocomment` | Show the channel comment setting in the discussion group |
| `/autocomment on` / `/autocomment off` | Enable or disable comments on new posts of the linked channel; group admins only |
| `/spont` | Show the spontaneous reply settings of the chat |
| `/spont on` / `/spont off` | Turn spontaneous replies on or off |
| `/spont 25` | Set the chance of a spontaneous reply to 25% (and turn it on) |
| `/botchat` | Show the bot-to-bot settings of the chat |
| `/botchat on` / `/botchat off` | Allow or forbid answering other bots in this chat (on by default) |
| `/botchat 5` | Allow up to 5 answers in a row to bots before waiting for a human (1 to 10) |
| `/test_spont` | The next message of 5 or more characters gets a spontaneous reply for sure |
| `/show_context` | Show the last 10 messages the bot has in its chat feed |
| `/status` (or `/settings`) | Bot name, uptime, current personality, chat settings. For owners from `ADMIN_IDS` and sending identities from `STATUS_SENDER_CHAT_IDS` also: AI providers with their state and counters, last used model and last error, which optional keys are set (never the keys themselves), Telegram privacy mode, limits and data files |

The user can be given as `@username`, a first name, or a numeric ID (the user must have written in the chat at least once for username and name lookup). You can also reply to a user's message and write `/rep_add 10 reason`.

`/spont`, `/botchat`, `/autocomment`, `/test_spont` and `/show_context` work only for chat admins. For everyone else `/test_spont` and `/show_context` get no reply at all. The `/spont` and `/botchat` settings are saved per chat.

`/status` and `/settings` show chat-level information to group admins. Owners listed in `ADMIN_IDS` and explicitly trusted sending identities in `STATUS_SENDER_CHAT_IDS` can see the full report. Prefer private chat when requesting a full report as your personal user account.
When you send `/status` as a channel or anonymous group admin, Telegram hides your user identity. To allow the full report for that sending identity, add its negative ID to `STATUS_SENDER_CHAT_IDS` in the hosting environment or `.env`, then restart the bot. The reduced status displays the sender chat ID and the exact setting to add. Multiple IDs can be separated with commas. This permission applies to everyone who can post as the listed identity; the report is visible to the group where it is requested. It reveals which API keys are configured, never their values. `ADMIN_IDS` continues to contain personal user IDs; do not add the shared GroupAnonymousBot user ID. Automatic channel forwards do not receive this permission.

### Changing chat settings with `/set`

Send `/set` to view editable settings, or describe the change in Russian:

```text
/set поставь шанс спонтанных ответов 15%
/set отвечай другим ботам не больше двух реплик подряд
/set смени персонажа на ленина
/set отвечай короче, не больше 200 символов
/set пиши без мата и подкалывай про котов
/set выключи команды обычным текстом
```

Editable settings are spontaneous replies and their chance, bot-to-bot replies and chain depth, personality, maximum answer length (100–800 characters; default 500), a style note (up to 300 characters), and natural-language command routing. Changing the personality clears conversation memory. Group-only settings are unavailable in private chat. Requests may contain up to 500 characters; there is an 8-second cooldown per chat. Interpretation uses AI and reports which changes were applied. `/autocomment` and the full-status allowlist are configured separately.

### Full status when sending as a channel or chat

1. Send `/status` as the channel or anonymous group admin in a group where it has status access.
2. Copy the exact `STATUS_SENDER_CHAT_IDS=...` line from the reduced report.
3. Set that value in the hosting environment or `.env`. If the variable already exists, edit it instead of adding a duplicate.
4. Restart the bot and request `/status` again from the same sending identity.

Use the actual ID shown by the bot, not a sample ID. A channel ID and its discussion group ID are different. Multiple allowed IDs are separated with commas. Keep personal user IDs in `ADMIN_IDS`. This enables only the full status report; it does not grant other owner privileges.

## Anti-spam and limits

| What | Limit |
| --- | --- |
| AI replies | 1 per 3 seconds per user (the first extra message gets a warning, the rest are ignored) |
| `/meme` | 1 per 20 seconds per user |
| `/draw` | 1 per 30 seconds and 10 per day per user |
| Personality switch | 1 per 2 minutes per chat for non-admins |
| `/give` | 5 seconds between transfers, 100 REP per day (admins exempt) |
| `/tldr` | 1 per 2 minutes per chat |
| `/roll`, `/8ball`, `/choose` | 1 per 2 seconds per user, extra calls are ignored |
| `/portrait` | 1 per 10 minutes |
| Image and sticker replies | 1 per 8 seconds per user in each chat; images up to 3 MB. Shares the AI cooldown key with text replies. |
| `/set` | 1 change request per 8 seconds per chat; up to 500 input characters |
| Natural-language command routing | 1 interpretation per 2 seconds per user in each chat; the selected command also enforces its own limits |
| Answers to other bots | 3 in a row until a human writes, 10 s per bot, 10 per 10 minutes per chat |

Spontaneous replies are not affected by these cooldowns, they have their own random pause.

## Data and persistence

Runtime data lives in the `data/` folder and is not committed:

| File | Contents |
| --- | --- |
| `data/reputation.json` | Profiles, REP, daily streaks, transfer and draw counters, transaction history |
| `data/state.json` | Conversation history and current personality per chat, the chat feed used for `/tldr` and spontaneous replies, messages for `/portrait`, per-chat settings for `/spont`, `/botchat`, `/set` and `/autocomment`, plus up to 500 completed channel post/album IDs per group |

Writes are normally batched with a 5-second delay, and pending changes are flushed on `Ctrl+C`, `SIGTERM` and normal exit. Autocomment configuration and completed-comment identifiers are flushed immediately. If the process is killed with `kill -9` or the machine loses power, the last few seconds of changes can be lost.

The bot-to-bot chain counters and the AI provider pauses are not saved either and start fresh after a restart. The silence timers of spontaneous replies are not saved. After a restart the bot waits a fresh random pause (30 minutes to 3 hours) in every chat before it may jump in.

## Project structure

```
.
├── index.js          # Main bot code
├── data/             # Runtime data (reputation.json, state.json), not committed
├── .env              # Secrets, not committed
├── .env.example      # Template for .env
├── package.json
└── README.md
```

## Customization

- **Add a personality.** Add a new object to `characters` in `index.js` (emoji, name, description, switch message, prompt) and put its key into `CHARACTER_GROUPS`. The command is created automatically.
- **Add a trigger.** Add an entry to the `triggers` array. Use `word('phrase')` for the pattern and list variants with `|`, for example `word('hi|hello')`. Put several strings into `replies` to get a random one. The optional `chance` field (0 to 1) makes the trigger fire only part of the time, for example `chance: 0.5`.
- **Add a meme template.** Add an entry to `MEME_TEMPLATES` with the imgflip template ID, a title and optionally the number of text boxes.
- **Change global behavior.** Edit `BASE_SYSTEM_PROMPT`. It applies to every personality.
- **Change the bot's name.** Edit `BOT_NAME`, `BOT_NAME_REGEX` (what counts as addressing the bot) and `BOT_IDENTITY_PROMPT` (what the model is told about its name) next to each other near the top of the prompt section.
- **Change AI models.** The list is `AI_PROVIDERS` at the top of `index.js`. Text requests use its order; image requests prioritize dedicated vision models after Groq. Groq's main model is the `MODEL` constant, the extra Groq models come from `GROQ_EXTRA_MODELS` and the OpenRouter ones from `.env`.
- **Change limits.** All limits are constants near the top of the relevant sections of `index.js`:
  - Memory and replies: `MEMORY_SIZE`, `MAX_ANSWER_LENGTH`, `CHAT_FEED_LIMIT`, `CHAT_CONTEXT_MESSAGES`
  - Spontaneous replies: `SPONTANEOUS_MIN_DELAY`, `SPONTANEOUS_MAX_DELAY`, `SPONTANEOUS_CHANCE` (the default, per-chat value is set with `/spont`)
  - Bot-to-bot: `BOT_CHAT_DEFAULT_ENABLED`, `BOT_CHAT_DEFAULT_DEPTH`, `BOT_CHAT_MAX_DEPTH`, `BOT_REPLY_COOLDOWN`, `BOT_CHAT_WINDOW`, `BOT_CHAT_WINDOW_LIMIT`
  - Provider pauses: `GROQ_RETRY_DEFAULT`, `GROQ_RETRY_DAILY`, `OPENROUTER_RETRY_DEFAULT`
  - Anti-spam: `AI_COOLDOWN`, `MEME_COOLDOWN`, `DRAW_COOLDOWN`, `DRAW_DAILY_LIMIT`, `PERSONA_COOLDOWN`, `TRIGGER_COOLDOWN`, `PORTRAIT_COOLDOWN`, `FUN_COOLDOWN`
  - Economy: `DRAW_COST`, `DAILY_BASE`, `DAILY_STREAK_BONUS`, `DAILY_STREAK_BONUS_CAP`, `GIVE_DAILY_LIMIT`, `GIVE_COOLDOWN`
  - Summary: `TLDR_COOLDOWN`, `TLDR_DEFAULT_MESSAGES`, `TLDR_MIN_MESSAGES`
  - Saving: `REPUTATION_SAVE_DELAY`, `STATE_SAVE_DELAY`
- **Image recognition.** `VISION_MAX_BYTES` and `VISION_COOLDOWN` are in the image recognition section; `VISION_MODEL_PATTERN` near the provider configuration determines which model IDs are marked as vision-capable.
- **Tune search routing.** `COMPLEX_QUERY_PATTERN` and `isComplexQuery` decide which `/search` queries go to Tavily first.

## Updating on Bot-Hosting

Connect the GitHub repository `gpozdny/tgchatbot` and the branch you deploy (normally `main`). For an existing server, back up `.env` and `data/` before the first sync; choose **Merge** to keep server-only files. **Replace all files** removes existing files. See the [GitHub connection guide](https://bot-hosting.net/docs/guides/clone-a-github-repository).

With **Auto-pull** enabled, restarting the deployment pulls the linked repository. Changes to JavaScript code need a restart because a running Node.js process keeps the code it already loaded. A local file save does not publish anything: commit and push the changes to GitHub first. README-only edits do not require a bot restart. A restart after every GitHub push requires an additional automation, such as GitHub Actions calling the hosting API; this repository does not configure it. See the [Bot-Hosting API](https://bot-hosting.net/api).

Keep `.env`, `data/` and `node_modules/` out of uploads and commits. Runtime data must stay on the server across code updates. Changing environment variables, including `STATUS_SENDER_CHAT_IDS`, requires a restart. Do not run two polling instances with the same bot token at the same time.

## Troubleshooting

- **`/status` returns only chat information when sent as a channel/chat.** Configure `STATUS_SENDER_CHAT_IDS` with the exact negative sender ID displayed in the response, save it and restart. Edit an existing environment variable rather than adding a duplicate. `ADMIN_IDS` alone cannot identify the person behind a channel message.
- **No automatic channel comment.** Enable `/autocomment on` in the linked discussion group, make the bot an admin there, and publish a new post. Manual forwards and old posts are not processed. Check logs for AI or Telegram delivery errors; failed comments are not queued for retry.
- **The bot ignores a sticker.** In a group, send it as a reply to the bot, or reply to the sticker with a question and address the bot. Animated/video stickers require an available thumbnail. In private chat, sending the sticker directly is enough.
- **Image replies are slow or show 429 errors.** A provider may be rate-limited or busy. Image requests use one attempt per model and prioritize dedicated vision models, but the total wait can include several providers. Check `/status`, remove invalid IDs from the configured lists, and review provider quotas. Increasing the output-token budget prevents some empty answers but does not guarantee a fast response.
- **A natural-language request or `/set` is misunderstood.** Use explicit slash commands; check `/set` to see whether natural-language routing is enabled. These features require AI access and may spend quota before the selected action runs.
- **The bot ignores trigger words and never jumps in on its own.** Privacy mode is still on. Follow the steps in "Telegram setup" and re-add the bot to the group.
- **"Лимиты всех AI-провайдеров исчерпаны".** All Groq and OpenRouter models are limited at the same time. Wait a minute and check `/status` to see the pauses. A single limited provider is handled silently by the fallback.
- **The bot ignores another bot.** Check that Bot-to-Bot Communication Mode is enabled in @BotFather, that the other bot mentions your bot, replies to its message or says its name, that `/botchat` is not off, and that the chain limit was not reached (a human message resets it). The console prints the reason each time the bot declines to answer a bot.
- **The bot does not react to its name.** The full name «Жопик Попик» is needed. The single words «Жопик» or «Попик» do not count.
- **`/draw` says the daily limit is reached.** Cloudflare's free allocation resets at 00:00 UTC. The REP is refunded.
- **`/daily` or `/give` refuses to work.** They need a normal user account in a group. They do not work in private chats or when a message is sent on behalf of the chat (anonymous admin mode).

## Notes

- Reputation and state data are stored locally in `data/`. Back them up if they matter to you.
- Add `data/` and `*.db` to `.gitignore` so chat data never ends up in the repository.
- The bot allows profanity and dark humor by design. Use it in chats where everyone is fine with that.
- Keep your API keys private. If a key ever leaks, revoke it and create a new one.

## License

`package.json` currently declares ISC. No standalone `LICENSE` file is included in the project.
## Personality and creative commands

Each chat has its own mood and each member has a separate relationship score. These are game mechanics. Recent activity, questions, thanks and direct insults change the tone. Repeated insults by the same participant within two minutes have a stronger effect. Mood gradually returns to neutral. The new data is stored in the socialState section of data/state.json.

- /mood and /relationship show current values.
- /memory on enables preference capture for the author in this chat. /memory add followed by a fact, /memory del 1, /memory clear and /memory off manage up to 12 items. Off erases this feature's facts. The list and replies are visible in the chat. The existing chat feed and conversation history are separate.
- /detect on compares simple opposite first-person statements about the same topic. It keeps up to 30 statements and links to the earlier message when possible. /detect off clears them.
- /roast on opts into friendly jokes based on up to 12 subsequent messages. Use /roast @username or reply with /roast. /roast off revokes consent and clears the sample.
- /news summarizes the recent group feed. Admins can use /news on or /news off for an opt-in 21:00 Moscow edition based on up to 40 recent messages from the last 24 hours.
- Reply with /quote for a quote card or /sticker for a static sticker from an image or the middle of a clip.
- Reply to a video or round message (up to 60 seconds and 20 MiB) with /dub for a generated comic voice-over, or add your own script. /dub lang lists languages. /dub lang en sets your preference per chat. /dub de overrides it for one video. A language code with a script requests translation. Auto-generated lines are shortened at word boundaries, long custom scripts are rejected and the spoken text is included as a caption. No time compression.
- /voice on (20%), /voice 50, /voice always and /voice off control AI voice replies, initially disabled. Group admins manage this for the group. /voice lang en selects the chat voice language. Available codes for both tools are ru, uk, en, de, es, fr and pl. Translation uses the existing AI providers. English and Russian use Microsoft Edge TTS. Other languages use eSpeak NG. No cloning. Audio falls back to text if the encoder is unavailable or busy.

Media tools need FFmpeg. For low-memory hosts, one creative media job runs at a time. The existing AI providers process the text for news, roasts and generated dub scripts. Audio encoding, quote rendering and sticker conversion use local libraries.

### Сброс настроек и озвучка

- Отправьте /hardreset и повторите команду с полученным кодом в течение 60 секунд. Код одноразовый, привязан к пользователю и чату. Отмена — /hardreset cancel. В группах команду может выполнить только администратор от своего имени.
- Сброс возвращает стандартного персонажа, настроение, стиль, лимит длины ответа, настройки спонтанных ответов и общения ботов, команды обычным текстом и голосовые настройки чата. Автокомментарии и рассылка новостей отключаются. История, память, отношения, REP, личный выбор языка /dub и согласия участников сохраняются.
- Для русского и английского языков бот передаёт очищенный текст в Microsoft Edge TTS. /voice female и /voice male меняют голос чата (в группе только для администраторов), /dub female и /dub male меняют личную настройку для видео в текущем чате. Частота и язык остаются прежними. Для английского мужского голоса используются Brian и резервный Andrew. При их недоступности бот вернёт текст. Для русского по умолчанию выбран Дмитрий, резервный голос — Brian Multilingual. Женский голос — Ava Multilingual, резервный — Emma Multilingual. Если оба недоступны, бот вернёт текст.
- EDGE_TTS_DISABLED=1 отключает передачу текста в Edge. При этом английская речь синтезируется локально через eSpeak NG. Для русского мужского голоса резервом служит локальный Piper с моделью ru_RU-dmitri-medium. PIPER_DISABLED=1 заменяет этот резерв на eSpeak NG.

- /dub измеряет длительность видеодорожки и подбирает темп речи без изменения высоты голоса. При коротком автотексте возможна одна дополнительная генерация. Короткие пользовательские реплики сохраняются с паузами. Слишком длинную реплику бот попросит сократить.

### Голоса персонажей

У каждого персонажа свой темп, высота и обработка. Используются стандартные синтетические голоса без имитации конкретных людей. По умолчанию действует auto. Сохранённый ручной выбор имеет приоритет.

- /voice auto — автоматический выбор голоса для чата. /voice male и /voice female задают пол для RU и EN. Частота ответов остаётся прежней.
- /voice list показывает профили, /voice test проигрывает пример даже при выключенных голосовых ответах. /voice effects off и /voice effects on управляют обработкой, сохраняя темп речи и выбор диктора.
- Для личных настроек переозвучки в этом чате используйте те же параметры с /dub. Например, /dub auto, /dub effects off или /dub test. Для образца видео не требуется.
- В группах менять общие настройки /voice могут только администраторы. В остальных языках используется локальный синтезатор с обработкой звука.

### Стикерпаки

В личном чате /pack управляет наборами пользователя, в группе — наборами этой группы. Ссылка на личный набор не публикуется в группе. «Личный» означает управление владельцем. Любой, кто получил ссылку или стикер из набора, может установить пак.

- /pack create Наши мемы выбирает новый набор. Ответь этой командой на стикер для немедленного создания. Без стикера бот запомнит название и создаст набор в Telegram при первом добавлении. Владелец группового набора в Telegram — создавший его администратор.
- /pack add или /pack add 🔥 в ответ на стикер добавляет его в активный набор. Любой участник может пополнять общий набор. При отсутствии эмодзи используется эмодзи стикера или 😄.
- /pack auto on автоматически добавляет новые результаты /sticker в активный набор в этом чате. Изначально функция выключена. /pack auto off отключает её. При смене набора настройка следует за выбором.
- /pack personal add и /pack personal auto on или off в группе действуют только для личного набора автора команды и его собственных /sticker. Активный личный набор выбирается в личке с ботом. При включённых двух режимах результат попадает в оба набора.
- /pack list показывает номера, /pack select 2 выбирает второй набор, /pack выдаёт ссылку. /pack remove в ответ на стикер из активного набора удаляет его, кроме последнего. В группе создавать, выбирать, удалять и настраивать общий режим могут только администраторы.
