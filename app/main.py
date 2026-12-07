from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.openapi.docs import get_swagger_ui_html
from swagger_ui_bundle import swagger_ui_path
from sqlalchemy import text
from . import auth, shop
from .db import Base, engine
from .catalog import seed

@asynccontextmanager
async def lifespan(app):
    Base.metadata.create_all(engine)
    seed()
    yield
    engine.dispose()

app = FastAPI(title="Fieldnotes Commerce API",version="1.0.0",lifespan=lifespan,docs_url=None,redoc_url=None)
app.include_router(auth.router)
app.include_router(shop.router)
app.mount("/swagger-assets",StaticFiles(directory=swagger_ui_path))

@app.get("/docs",include_in_schema=False)
def docs():
    return get_swagger_ui_html(openapi_url="/openapi.json",title="Fieldnotes · API",swagger_js_url="/swagger-assets/swagger-ui-bundle.js",swagger_css_url="/swagger-assets/swagger-ui.css",swagger_favicon_url="/favicon.svg")

@app.get("/health",tags=["System"])
def health():
    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))
    return {"status":"ok"}

app.mount("/",StaticFiles(directory=Path(__file__).parent/"static",html=True))
