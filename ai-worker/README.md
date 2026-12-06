# Mehul Study Circle — AI setup

The public website is hosted on GitHub Pages, which only serves static files. The AI key must stay in a private backend secret, never in `index.html` or `ai-config.js`.

## One-time setup

1. Create or sign in to a Cloudflare account and install Wrangler (`npm install -g wrangler`).
2. Put `worker.js` and `wrangler.toml` in one folder, then run `wrangler login` and `wrangler deploy` from that folder.
3. In Cloudflare's Worker settings, add the secret named `OPENAI_API_KEY` using an OpenAI API key. Do not paste the key into GitHub or this chat. OpenAI API usage is billed separately from a ChatGPT subscription; check current [API pricing](https://developers.openai.com/api/docs/pricing) and set an appropriate usage limit in the provider account.
4. Copy the deployed `workers.dev` URL into `ai-config.js` as `window.MEHUL_AI_ENDPOINT = "https://your-worker.workers.dev";` and publish that small config file to GitHub Pages.

The Worker allows requests only from the published site, applies an approximate limit of 8 requests per minute per IP address, caps note/question sizes, limits answer length, and sends `store: false` to the Responses API. Cloudflare rate limits are approximate, so also set an API spending limit with the provider.

If `namespace_id` in `wrangler.toml` is already used in your Cloudflare account, replace it with another unused positive number before deploying.

