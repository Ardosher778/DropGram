# DropGram

Telegram-style Android messenger prototype (Kotlin/Jetpack Compose + FastAPI). Phone numbers are treated as user-chosen identifiers; SMS verification is intentionally not used. **Because numbers are not verified, anyone who knows a number can impersonate its account. Do not use real phone numbers or deploy with real users until proper authentication is added.**

## Current API

- Existing registration, search, direct messages and WebSocket updates.
- Profile status, avatar URL and private-profile setting: `PATCH /profile`.
- Groups/channels: `POST /groups`, `GET /groups`, `POST /groups/{id}/join`, and group message endpoints. Channels are admin-post-only.
- Uploads up to 20 MB: `POST /upload` (multipart field `file`); supported images, video, audio and documents. Files are stored locally under `uploads/` and served from `/media/`.
- Direct-message read receipts, edit, delete and forward endpoints.
- Block/unblock, report, and push-token registration endpoints.

## Run locally

```bash
pip install -r requirements.txt
uvicorn server:app --host 0.0.0.0 --port 8000
```

The app currently persists data in SQLite (`messenger.db`); set `DATABASE_PATH` and `MEDIA_DIR` to change locations. Run only one Uvicorn process: WebSocket connections are held in process memory. Back up the database and uploaded files.

## Important deployment gaps

This repository's current API implementation is SQLite-based; it does **not** yet provide PostgreSQL/Redis adapters, multi-process WebSocket fan-out, or cloud object storage. Push tokens can be registered, but delivery requires Firebase Admin credentials and client-side Firebase setup (`FIREBASE_CREDENTIALS` alone does not complete setup). The Android UI also needs wiring for the new profile, groups, media, message actions, and privacy APIs. These require deployment credentials/configuration and should not be considered production-ready.
