# Veyra AI 1.7.0 beta 9

Configure the optional Echo integration to read the latest scheduled README check results. Both the server and the bot require sender allowlists. Use an independent shared secret and HTTPS. See README for configuration.

npm run check passed including sender isolation, invalid secrets, guild checks and quotas. Discord delivery was not tested live.

This source prerelease includes earlier agent betas. Back up the data volume first. On Node 24 run npm ci, npm run check and npm start. See README for setup and limitations.
