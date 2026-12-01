from pathlib import Path

from fastapi.staticfiles import StaticFiles

from server import app

# Serve the responsive browser client at / while keeping API and /media routes intact.
WEB_DIR = Path(__file__).parent / "web"
app.mount("/", StaticFiles(directory=str(WEB_DIR), html=True), name="web")
