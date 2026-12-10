from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from fastapi.openapi.docs import get_swagger_ui_html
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
app.mount("/swagger-assets",StaticFiles(packages=[("fastapi_offline", "static")]))

@app.get("/docs",include_in_schema=False)
def docs():
    return get_swagger_ui_html(openapi_url="/openapi.json",title="Fieldnotes · API",swagger_js_url="/swagger-assets/swagger-ui-bundle.js",swagger_css_url="/swagger-assets/swagger-ui.css",swagger_favicon_url="/favicon.svg")

@app.get("/health",tags=["System"])
def health():
    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))
    return {"status":"ok"}

@app.get("/wishlist", include_in_schema=False)
@app.get("/bag", include_in_schema=False)
@app.get("/checkout", include_in_schema=False)
@app.get("/orders", include_in_schema=False)
@app.get("/signin", include_in_schema=False)
@app.get("/confirmation/{order_id:int}", include_in_schema=False)
def shopping_page():
    return FileResponse(Path(__file__).parent / "static" / "shopping.html")

app.mount("/",StaticFiles(directory=Path(__file__).parent/"static",html=True))
