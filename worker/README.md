# KI-Tutor: Cloudflare Worker setup (free, about 10 minutes)

The app on GitHub Pages stays where it is. This small Worker sits between the app and Google Gemini,
keeps your API key secret and limits how many questions each user can ask per day.

## 1. Get a free Gemini API key
1. Go to https://aistudio.google.com and sign in with a Google account.
2. Click **Get API key** → **Create API key**. Copy it and keep it private (don't paste it into the app, chats or GitHub).

## 2. Create the Worker
1. Create a free account at https://dash.cloudflare.com (Workers free plan).
2. **Workers & Pages** → **Create** → **Create Worker** → give it a name, e.g. `netzwerk-tutor` → **Deploy**.
3. Click **Edit code**, delete everything, paste the whole content of `worker/worker.js`, click **Deploy**.

## 3. Add your key as a secret
1. In the Worker: **Settings** → **Variables and Secrets** → **Add**.
2. Type: **Secret**, Name: `GEMINI_API_KEY`, Value: your key → **Deploy**.
3. Optional (Type **Text**):
   - `DAILY_LIMIT` – questions per user per day (default 40)
   - `GEMINI_MODEL` – default `gemini-flash-latest`
   - `ALLOWED_ORIGIN` – default `https://ighafoor0312-beep.github.io`

## 4. Optional: exact daily limit
**Storage & Databases** → **KV** → create a namespace, then in the Worker **Settings** → **Bindings** → **Add** → **KV namespace**, variable name `LIMITS`.
Without it the limit still works, just per Cloudflare server.

## 5. Connect the app
Open `https://<your-worker>.workers.dev/` in a browser – it should show `"configured": true`.
Put that address into `src/config.json` (`"tutorUrl": "https://<your-worker>.workers.dev"`), run `python3 build.py` in `src/`, commit and push.

## Updating the Worker later
From the `worker/` folder: `npx wrangler login` (once), then `npx wrangler deploy`. The `GEMINI_API_KEY` secret stays in Cloudflare. Check `https://netzwerk-tutor.ighafoor0312.workers.dev/` shows the new `version`.

## Privacy and limits
- Google's free tier may use prompts to improve its products; learners should not type personal information (the app shows this notice).
- If the free quota is used up, the tutor shows a "try again later" message.
- To switch providers or to a paid key later, only the Worker changes – the app stays the same.
