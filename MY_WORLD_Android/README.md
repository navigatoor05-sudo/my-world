# MY WORLD — Android online edition

Starter project for an online-only Android app built with HTML, CSS and JavaScript, wrapped with Capacitor, and backed by Cloudflare Workers + D1 + R2. No Supabase, Telegram, or webhook is used.

## What is included

- Android-ready mobile client (vanilla HTML/CSS/JS + Capacitor).
- Cloudflare Worker API with anonymous installation sessions; no registration or login screen.
- D1 schema for isolated user worlds, characters, needs, relationships, memories, events and messages.
- Per-world AI configuration with encrypted API-key storage (AES-GCM; encryption key is a Worker secret).
- OpenAI-compatible chat-completions adapter for AI narration.
- R2 portrait upload and authenticated retrieval endpoints.
- Scheduled world tick that advances needs and records background simulation summaries.
- Setup and deployment instructions.

## Important scope note

This is a runnable foundation, not the complete 24-section life simulator. The first iteration implements anonymous session access, configurable server address, world/character CRUD, event interaction, AI configuration, portrait storage and a basic scheduled needs tick. Advanced autonomous planning, robust relationship modelling, knowledge boundaries, delayed message decisions, inventory/economy, push notifications, migrations and production-grade moderation/abuse controls remain follow-up work.

## Architecture

`Android APK (Capacitor WebView) -> HTTPS Worker API -> D1 + R2 -> user-configured AI provider`

The mobile app does not contain AI provider secrets. The API key is sent once over HTTPS to the Worker, encrypted there, and never returned to the client. The Worker decrypts it only when making an AI request.

## Requirements

- Node.js 20+
- npm
- Android Studio + Android SDK (for APK builds)
- Cloudflare account (Workers, D1, R2)
- An AI provider API key for AI features

## Quick start

See:
- `docs/ANDROID_BUILD.md` — generate and build the Android project.
- `docs/CLOUDFLARE_DEPLOY.md` — create D1/R2 and deploy the API.
- `docs/SECURITY.md` — secrets and deployment precautions.

The app opens directly to **My Worlds**. Open **Settings → Server address** and enter the server IP/URL. The address is saved on the device. No account or registration is required; the server creates an anonymous installation session automatically.
