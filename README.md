# TalkieTalkieJunkieDude

A Telegram chat bot named Zhopik Popik (Жопик Попик) with switchable personalities. It runs on the Groq API (`qwen/qwen3.8-27b`) and automatically falls back to OpenRouter models when Groq hits its limits. It replies in character, remembers the conversation, reacts to trigger words, joins conversations on its own from time to time, generates images and memes, summarizes the chat, and has a reputation system with daily rewards, transfers and mini-games.

The bot's language is Russian.

## Features

- **Its own name.** The bot knows it is called «Жопик Попик» in every personality. Saying the name in a group (in any case, in common grammatical forms, with punctuation or hyphens between the words) counts as addressing the bot, so it replies without a mention or a reply.
- **Reliable AI.** Groq's main model first, then two more Groq models (each has its own daily quota), then two OpenRouter models. When a model's limit is reached the bot switches to the next one and returns to the first one on its own once its limit is restored.
- **17 personalities.** Switch with a command, for example `/gopnik`, `/toxic`, `/nietzsche`. Full list with descriptions: `/characters`.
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
- **Image recognition.** Send a photo (or an image as a file) and the bot looks at it and replies in character. In groups add the bot's name or an `@mention` to the caption, or reply to the bot with the photo. Stickers sent in private chats get a reply; in groups, send the sticker as a reply to the bot. You can also reply to any photo or sticker with a question and mention the bot. Static stickers are analyzed directly; animated and video stickers use their still thumbnail when available (motion is not analyzed). Uses vision-capable models only: Groq's `qwen/qwen3.8-27b` first, then the OpenRouter models that accept images, then `VISION_MODEL` if set. Images are limited to 3 MB. Pictures are never saved: only a text note stays in the memory.
- **Meme generator.** `/meme` captions imgflip templates, including templates with three or four text fields.
- **Utilities.** Weather, currency rates and web search.
- **Anti-spam.** Per-user cooldowns on AI replies, `/meme`, `/draw` and personality switches, plus a daily `/draw` limit.
- **Persistence.** Reputation, conversation history, chat feed, portrait messages and per-chat settings survive restarts.
- **Admin tools.** Add, remove or set a user's REP, configure spontaneous replies and bot-to-bot chat, debug commands, and `/status` to inspect the bot's models, limits and settings.
- **Command menu.** Commands are registered with Telegram, so they show up when you type `/`.

## Requirements

- Node.js 18 or newer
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

Create a `.env` file in the project root (use `.env.example` as a template):

```env
BOT_TOKEN=your_telegram_bot_token
GROQ_API_KEY=your_groq_api_key
OPENROUTER_API_KEY=your_openrouter_api_key
ADMIN_IDS=123456789,987654321

# optional: override the fallback models
# OPENROUTER_MODEL=google/gemma-4-31b-it:free
# OPENROUTER_FALLBACK_MODEL=openai/gpt-oss-120b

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
| `OPENROUTER_FALLBACK_MODEL` | no | Second fallback model. Default `openai/gpt-oss-120b` (text only) |
| `OPENROUTER_FALLBACK_MODEL_2` | no | Third OpenRouter model, tried after `OPENROUTER_FALLBACK_MODEL`. |
| `OPENROUTER_EXTRA_MODELS` | no | Comma-separated extra OpenRouter models tried after the ones above. Has a built-in default list of free models. Empty value turns them off. |
| `VISION_MODEL` | no | OpenRouter model used only for image requests, as the last fallback. It must accept images. |
| `VISION_EXTRA_MODELS` | no | Comma-separated extra image-only models tried after `VISION_MODEL`. Default `nvidia/nemotron-3.5-super-vl:free`. Empty value turns them off. |
| `ADMIN_IDS` | no | Comma-separated Telegram user IDs of the bot's owners. They can use admin commands in private chat and see the full `/status`. In groups, chat admins are checked through Telegram. |
| `STATUS_SENDER_CHAT_IDS` | no | Comma-separated channel/group IDs allowed to request the full /status when sending as that channel/group. Does not grant other owner privileges. Empty by default. |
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

1. Sign up or log in at [dash.cloudflare.com](https://dash.cloudflare.com). The free plan works and no card is needed.
2. Open **AI → Workers AI** and click **Use REST API**.
3. Copy the **Account ID** into `CF_ACCOUNT_ID`.
4. Click **Create a Workers AI API Token** (Workers AI read and edit permissions), create it and copy the token into `CF_API_TOKEN`. It is shown only once.

The free allocation is 10,000 Neurons per day, roughly 170 images at default settings. It resets at 00:00 UTC. When the limit is reached the bot says so and refunds the REP.

## AI providers and fallback

Every AI request (replies, `/tldr`, `/portrait`, `/draw` prompt translation) goes through one function that tries the providers in order:

1. **Groq**, model `qwen/qwen3.8-27b` (main model, also reads images).
2. **Groq**, `openai/gpt-oss-120b` and 3. **Groq**, `openai/gpt-oss-20b` (same key, but Groq counts limits per model, so each has its own daily quota; text only). Change them with `GROQ_EXTRA_MODELS`.
4. **OpenRouter**, `OPENROUTER_MODEL`, then `OPENROUTER_FALLBACK_MODEL`, then `OPENROUTER_FALLBACK_MODEL_2`.
5. **OpenRouter**, built-in free extras `OPENROUTER_EXTRA_MODELS` (default `nvidia/nemotron-3-ultra-550b-a55b:free`, `google/gemma-4-26b-a4b-it:free`). Your models from `.env` always come first.
6. **OpenRouter**, `VISION_MODEL`, then `VISION_EXTRA_MODELS` (default `nvidia/nemotron-3.5-super-vl:free`). Only for requests with images.

When a Groq model answers with a rate limit, a server error, a connection error, or an authorization or model-not-found error (401, 403, 404, 408), the bot moves on to the next provider and does not touch that model again until the pause suggested by Groq's response headers is over (5 minutes if there is no hint, 1 hour for a daily limit). Then the next request probes it again and the bot returns to the first available model automatically. Each OpenRouter model has its own pause. Text requests get up to 3 application-level attempts. Image requests use one attempt per model, disable SDK retries, and have a 45-second timeout per model. A model that does not exist (404) is skipped for 30 minutes. A bad request (for example a 400) to the main Groq model is shown as an error and not retried elsewhere, so real bugs do not stay hidden. Requests with images only use models that accept images. Their order is Groq, dedicated models from VISION_MODEL and VISION_EXTRA_MODELS, then other vision-capable OpenRouter models. An empty final answer triggers fallback; image requests allow at least 4096 output tokens, including reasoning.

If every provider is limited, users get "Лимиты всех AI-провайдеров исчерпаны". Spontaneous replies and answers to other bots stay silent on errors.

Use `/status` (see Admin commands) to see which provider is active, which ones are paused, how many requests each served and what the last error was.

## Automatic channel comments

1. In the Telegram channel settings, link a discussion group under **Discussion**.
2. Add this bot to that discussion group and make it an administrator. The bot does not need to publish messages in the channel itself.
3. Restart the bot after installing this version. A group administrator can enable the feature with `/autocomment on` inside the discussion group.
4. Publish a new post in the linked channel. The bot replies to its automatic forward in the discussion group, so the reply appears in the post's comments.

`/autocomment` shows the setting; `/autocomment off` disables it. It is off by default and uses the group's current personality and answer length. It only handles automatic forwards from the configured linked channel, not manual forwards or ordinary reader comments. It does not backfill old posts.

Text, captions and polls are used as context. Photos are analyzed using the existing vision providers; albums receive one comment based on the collected captions and one available image. Video/audio contents are not transcribed or analyzed; for posts without accessible text or an image the bot gives a general reaction. Model or delivery failures are logged and may leave a post without a comment; there is no automatic retry queue. Each comment consumes AI quota.

Settings and the most recent 500 completed post/album identifiers are saved in `data/state.json` to suppress duplicate deliveries across restarts. A crash between sending a comment and saving state can still cause a duplicate. Albums are collected for 1.5 seconds; an in-progress album can be interrupted by a restart.

## Running

```bash
npm start
```

or

```bash
node index.js
```

Stop it with `Ctrl+C`. On shutdown the bot writes pending data to disk, so nothing is lost.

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

### Personalities

`/gopnik`, `/toxic`, `/scientist`, `/narkoman`, `/anime`, `/femboy`, `/dostoevsky`, `/lenin`, `/putin`, `/nietzsche`, `/sartre`, `/camus`, `/trump`, `/kafka`, `/chekhov`, `/satan`, `/god`

The default personality is `gopnik`. Some characters are satirical role-play and do not represent real statements.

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
| `/tldr` | Short retelling of the last 30 messages of the chat. `/tldr 50` takes more, from 5 up to 40 (the size of the stored feed). One summary per 2 minutes per chat. Groups only. |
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
| `/rate` | Currency rates against the ruble (USD, EUR, CNY, KZT) |
| `/search query` | Web search. Short, simple queries go to Wikipedia. Questions, long phrases and queries about fresh data (prices, news, "today") go to Tavily first when `TAVILY_API_KEY` is set. If one source finds nothing, the other is tried. |

### Admin commands

| Command | Description |
| --- | --- |
| `/rep_add @username 10 reason` | Add REP |
| `/rep_remove @username 5 reason` | Remove REP |
| `/rep_set @username 100 reason` | Set REP to an exact value |
| `/spont` | Show the spontaneous reply settings of the chat |
| `/spont on` / `/spont off` | Turn spontaneous replies on or off |
| `/spont 25` | Set the chance of a spontaneous reply to 25% (and turn it on) |
| `/botchat` | Show the bot-to-bot settings of the chat |
| `/botchat on` / `/botchat off` | Allow or forbid answering other bots in this chat (on by default) |
| `/botchat 5` | Allow up to 5 answers in a row to bots before waiting for a human (1 to 10) |
| `/test_spont` | The next message of 5 or more characters gets a spontaneous reply for sure |
| `/show_context` | Show the last 10 messages the bot has in its chat feed |
| `/status` (or `/settings`) | Bot name, uptime, current personality, chat settings. For owners from `ADMIN_IDS` also: AI providers with their state and counters, last used model and last error, which optional keys are set (never the keys themselves), Telegram privacy mode, limits and data files |

The user can be given as `@username`, a first name, or a numeric ID (the user must have written in the chat at least once for username and name lookup). You can also reply to a user's message and write `/rep_add 10 reason`.

`/spont`, `/botchat`, `/test_spont` and `/show_context` work only for chat admins. For everyone else `/test_spont` and `/show_context` get no reply at all. The `/spont` and `/botchat` settings are saved per chat.

`/status` is for chat admins and owners. Chat admins see the bot and chat part, owners (`ADMIN_IDS`) see everything. The full report is best requested in a private chat with the bot.
When you send `/status` as a channel or anonymous group admin, Telegram hides your user identity. To allow the full report for that sending identity, add its negative ID to `STATUS_SENDER_CHAT_IDS` in the hosting environment or `.env`, then restart the bot. The reduced status displays the sender chat ID and the exact setting to add. Multiple IDs can be separated with commas. This permission applies to everyone who can post as the listed identity; the report is visible to the group where it is requested. It reveals which API keys are configured, never their values. `ADMIN_IDS` continues to contain personal user IDs; do not add the shared GroupAnonymousBot user ID. Automatic channel forwards do not receive this permission.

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
| Image replies | 1 per 8 seconds per user, images up to 3 MB |
| Answers to other bots | 3 in a row until a human writes, 10 s per bot, 10 per 10 minutes per chat |

Spontaneous replies are not affected by these cooldowns, they have their own random pause.

## Data and persistence

Runtime data lives in the `data/` folder and is not committed:

| File | Contents |
| --- | --- |
| `data/reputation.json` | Profiles, REP, daily streaks, transfer and draw counters, transaction history |
| `data/state.json` | Conversation history and current personality per chat, the chat feed used for `/tldr` and spontaneous replies, messages for `/portrait`, per-chat settings such as `/spont` and `/botchat` |

Both files are written with a short delay (5 seconds after the last change) to avoid writing to disk on every message, and are flushed on `Ctrl+C`, `SIGTERM` and normal exit. If the process is killed with `kill -9` or the machine loses power, the last few seconds of changes can be lost.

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
- **Change AI models.** The list is `AI_PROVIDERS` at the top of `index.js`, tried in that order. Groq's main model is the `MODEL` constant, the extra Groq models come from `GROQ_EXTRA_MODELS` and the OpenRouter ones from `.env`.
- **Change limits.** All limits are constants near the top of the relevant sections of `index.js`:
  - Memory and replies: `MEMORY_SIZE`, `MAX_ANSWER_LENGTH`, `CHAT_FEED_LIMIT`, `CHAT_CONTEXT_MESSAGES`
  - Spontaneous replies: `SPONTANEOUS_MIN_DELAY`, `SPONTANEOUS_MAX_DELAY`, `SPONTANEOUS_CHANCE` (the default, per-chat value is set with `/spont`)
  - Bot-to-bot: `BOT_CHAT_DEFAULT_ENABLED`, `BOT_CHAT_DEFAULT_DEPTH`, `BOT_CHAT_MAX_DEPTH`, `BOT_REPLY_COOLDOWN`, `BOT_CHAT_WINDOW`, `BOT_CHAT_WINDOW_LIMIT`
  - Provider pauses: `GROQ_RETRY_DEFAULT`, `GROQ_RETRY_DAILY`, `OPENROUTER_RETRY_DEFAULT`
  - Anti-spam: `AI_COOLDOWN`, `MEME_COOLDOWN`, `DRAW_COOLDOWN`, `DRAW_DAILY_LIMIT`, `PERSONA_COOLDOWN`, `TRIGGER_COOLDOWN`, `PORTRAIT_COOLDOWN`, `FUN_COOLDOWN`
  - Economy: `DRAW_COST`, `DAILY_BASE`, `DAILY_STREAK_BONUS`, `DAILY_STREAK_BONUS_CAP`, `GIVE_DAILY_LIMIT`, `GIVE_COOLDOWN`
  - Summary: `TLDR_COOLDOWN`, `TLDR_DEFAULT_MESSAGES`, `TLDR_MIN_MESSAGES`
  - Saving: `REPUTATION_SAVE_DELAY`, `STATE_SAVE_DELAY`
- **Image recognition.** `VISION_MAX_BYTES`, `VISION_COOLDOWN` and `VISION_MODEL_PATTERN` (which OpenRouter model ids are treated as vision-capable) are in the image recognition section of `index.js`.
- **Tune search routing.** `COMPLEX_QUERY_PATTERN` and `isComplexQuery` decide which `/search` queries go to Tavily first.

## Troubleshooting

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

Add a license of your choice, for example MIT.