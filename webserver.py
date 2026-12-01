from pathlib import Path
from fastapi.staticfiles import StaticFiles

from server import app
from web.features_api import router as features_router
from web.features_extra import router as extra_features_router
from web.auth_extra import router as auth_router

app.include_router(features_router)
app.include_router(extra_features_router)
app.include_router(auth_router)

WEB_DIR=Path(__file__).parent/'web'
app.mount('/',StaticFiles(directory=str(WEB_DIR),html=True),name='web')
