from pathlib import Path

from fastapi.staticfiles import StaticFiles

from server import app
from web.features_api import router as features_router

app.include_router(features_router)

# Keep the browser client mounted last so it cannot shadow API endpoints.
WEB_DIR = Path(__file__).parent / "web"
app.mount("/", StaticFiles(directory=str(WEB_DIR), html=True), name="web")
