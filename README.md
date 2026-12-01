# DropGram

Telegram-style messenger prototype with an Android app and responsive web/PWA clients for iPhone, Android and desktop. Phone numbers are user-chosen identifiers without SMS verification, so account ownership is not proven; do not use real numbers or sensitive data.

## Web + API

```bash
pip install -r requirements.txt
uvicorn webserver:app --host 0.0.0.0 --port 8000
```

Open the server address in a browser. Public deployment requires HTTPS. iPhone users can use Safari → Share → Add to Home Screen; Android users can install the PWA in Chrome or download the APK from GitHub Actions.

The web prototype supports direct chats, media upload, profile/status, groups/channels, read receipts, editing/deleting/forwarding, blocking/reporting, instant direct-message reactions (tap to toggle; reaction chips show avatars and names), story posts with expiry/view counts, and chat archive/unarchive. Stories currently support text or uploaded image/video. A click on the chat list heading scrolls the open list to its top.

## Android APK

The Kotlin/Jetpack Compose client remains available through the `Build APK` GitHub Actions workflow. Set the Android app API base URL to the deployed HTTPS host.

## Current limitations

This is a prototype, not a feature-complete Telegram clone. Star payments, bot platform/mini-apps, premium, voice/video calls, story archive, group membership management, reaction support in groups/channels, PostgreSQL/Redis, cloud file storage, multi-process realtime fan-out and actual push delivery need additional implementation and credentials. Current storage is SQLite and local `uploads/`, and browser chat refresh polls the API. SMS-free phone login permits impersonation; add a real authentication method before public use.
