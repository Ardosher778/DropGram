from pathlib import Path
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware

from server import app
from web.features_api import router as features_router
from web.features_extra import router as extra_features_router
from web.auth_extra import router as auth_router

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://ardosher778.github.io",
        "https://dropgram.onrender.com",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ],
    allow_origin_regex=r"https://.*\.github\.io",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(features_router)
app.include_router(extra_features_router)
app.include_router(auth_router)

WEB_DIR=Path(__file__).parent/'web'
app.mount('/',StaticFiles(directory=str(WEB_DIR),html=True),name='web')
