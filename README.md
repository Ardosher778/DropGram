# DropGram

Telegram-style messenger prototype with an Android app and a responsive browser/PWA client for iPhone, Android and desktop. Phone numbers are treated as user-chosen identifiers; SMS verification is intentionally not used. **Because numbers are not verified, anyone who knows a number can impersonate its account. Do not use real phone numbers or deploy with real users until proper authentication is added.**

## Run the web app and API

```bash
pip install -r requirements.txt
uvicorn webserver:app --host 0.0.0.0 --port 8000
```

Open `http://<server-address>:8000` on a device on the same network. For public access use a domain with HTTPS. On iPhone, open the HTTPS site in Safari and use **Share → Add to Home Screen**. Android Chrome can offer **Install app**; users can also install the APK from the GitHub Actions artifact. The PWA shell is cached for launch, but messaging requires a network connection.

The web client includes SMS-free phone identifier login, search, direct text chats, media upload, profile/status/privacy settings, group/channel creation, message read indicators, edit/delete/forward and block/report controls. New groups/channels are created via the API; broader member management and a polished group conversation view are still future work.

## Android APK

The existing Kotlin/Jetpack Compose project can still build an APK using the `Build APK` GitHub Actions workflow. Configure the Android app's server address to the same HTTPS API host.

## API and storage notes

The FastAPI API provides registration, search, direct messages, uploads (up to 20 MB), profile settings, groups/channels, read receipts, editing/deleting/forwarding, block/report and push-token registration. Data currently uses SQLite (`messenger.db`) and uploads are stored locally under `uploads/`. Set `DATABASE_PATH` and `MEDIA_DIR` to change those locations. The in-memory WebSocket map is single-process only; the browser currently polls messages periodically.

PostgreSQL/Redis adapters, cloud object storage, multi-process realtime fan-out and actual push delivery are not configured. Push notifications require Firebase credentials and client-side setup. Treat this as a prototype, not a production-ready secure messenger.
