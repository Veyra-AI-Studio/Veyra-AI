# Veyra Echo

A single-server Discord assistant. Try `/echo prompt:Explain recursion code:True`. Only the person asking sees the response. Echo sends the supplied prompt to Groq and reads no channel history. Do not submit sensitive information. Anyone allowed to use the command can consume your quota. Restrict it in Discord server integration settings and monitor usage.

1. Create a dedicated application in the [Discord Developer Portal](https://discord.com/developers/applications). Name it Veyra Echo. Upload the [avatar](https://veyra-ai-studio.viridmap32.chatgpt.site/echo.webp) or the PNG from the static website ZIP. Under Bot, generate a token and keep it private.
2. Install the application to your server using Guild Install with bot and applications.commands scopes. Grant View Channels and Send Messages where needed. Leave the Interactions Endpoint URL empty for gateway delivery. Enable Developer Mode in Discord Advanced settings and right-click your server to copy the server ID.
3. Create a [Groq key](https://console.groq.com/keys). [Deploy to Render](https://render.com/deploy?repo=https://github.com/lowtidecoder/Veyra-AI) and enter DISCORD_TOKEN, DISCORD_GUILD_ID (server ID) and GROQ_API_KEY in the private environment fields. Review the worker price and Groq usage costs before confirming. Never commit credentials or put them in the static site.
4. Wait for “Veyra Echo ready” in worker logs, then try /echo. Updates require a manual redeploy. Optional GROQ_MODEL overrides the default llama-3.3-70b-versatile.

For local hosting use Node.js 24, run `npm ci` in this folder, set the same private environment variables and run `npm start`. Run tests with `npm test`. Use one worker per bot token.
