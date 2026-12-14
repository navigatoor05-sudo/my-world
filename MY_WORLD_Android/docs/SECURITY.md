# Security notes

- Passwords are hashed with PBKDF2-SHA-256 and a per-user random salt.
- Session tokens are HMAC-signed and expire after the configured lifetime.
- Every world query is scoped to the authenticated account.
- AI provider keys are encrypted at rest using AES-GCM with a Worker secret. Keys are never returned by API endpoints.
- Portrait upload accepts JPEG, PNG and WebP up to 5 MB. Portrait retrieval checks the authenticated user's key prefix.
- All deployed traffic must use HTTPS.

## Before public release

This is a prototype foundation. Add rate limiting for authentication and AI calls, email verification or another account-recovery flow, account deletion/export, stricter CORS allowlisting, request-size limits, provider URL allowlisting/SSRF protections, abuse monitoring, backups, structured audit logs, and a reviewed privacy policy. Consider a stronger managed authentication solution if the app becomes public.

Never commit `.dev.vars`, Cloudflare secrets, AI keys, signing keys, or production database exports.
