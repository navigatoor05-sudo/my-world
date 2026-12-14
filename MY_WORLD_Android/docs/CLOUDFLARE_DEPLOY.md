# Deploy the MY WORLD API to Cloudflare

This setup uses Workers for the API, D1 for relational data, R2 for portraits, and Cron Triggers for periodic simulation ticks. It does not use Supabase or Telegram.

## 1. Install Wrangler

```bash
cd worker
npm install
npx wrangler login
```

## 2. Create D1 and R2 resources

```bash
npx wrangler d1 create my-world-db
npx wrangler r2 bucket create my-world-portraits
```

Copy the D1 `database_id` from the command output into `worker/wrangler.toml`, replacing `REPLACE_WITH_D1_DATABASE_ID`.

## 3. Add secrets

Generate two long random values (at least 32 random bytes each) and set them as Worker secrets:

```bash
npx wrangler secret put JWT_SECRET
npx wrangler secret put AI_ENCRYPTION_SECRET
```

Do not commit either secret to GitHub. If `AI_ENCRYPTION_SECRET` is lost, encrypted per-world provider keys cannot be decrypted again.

## 4. Apply database schema

```bash
npx wrangler d1 migrations apply my-world-db --remote
```

## 5. Deploy

```bash
npx wrangler deploy
```

Wrangler prints the Worker HTTPS URL. Open `mobile/src/config.js` and set:

```js
export const API_BASE_URL = 'https://YOUR-WORKER.YOUR-SUBDOMAIN.workers.dev';
```

Then follow `ANDROID_BUILD.md` to build the APK.

## 6. Verify

Open `https://YOUR-WORKER.../health` in a browser. Expected response:

```json
{"ok":true,"service":"my-world-api","version":"0.1.0"}
```

## Scheduled simulation

The Worker has a Cron Trigger every 15 minutes. It advances basic character needs and world game minutes. This is an initial tick only; autonomous character planning, AI-driven activities, delayed responses, and event scheduling are not fully implemented yet.
