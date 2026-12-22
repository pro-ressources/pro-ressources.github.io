"""
Point d'entrée de l'API ProRessources.

- CORS stricte (origines explicites, jamais "*")
- Aucun mode debug
- Les erreurs non gérées ne fuient jamais de traceback
- Documentation Swagger disponible sur /api/docs
"""

import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import materials, config, clients, devis
from app.core.config import settings
from app.core.database import Base, engine, upgrade_schema
import app.models  # noqa: F401

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("proressources")

# Création automatique des tables et mise à niveau du schéma
Base.metadata.create_all(bind=engine)
upgrade_schema(engine)

app = FastAPI(
    title="ProRessources API",
    description="API pour le site de ressources techniques ProRessources.",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url=None,
)

# ── CORS stricte ────────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition", "X-Devis-Numero"],
)


# ── Gestionnaire d'erreurs global ───────────────────────────────────────────
@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception("Erreur non gérée sur %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={"detail": "Erreur interne du serveur"},
    )


# ── Routes ──────────────────────────────────────────────────────────────────
app.include_router(materials.router)
app.include_router(config.router)
app.include_router(clients.router)
app.include_router(devis.router)



@app.get("/api/health", tags=["Système"])
def health_check():
    """Vérification de santé de l'API."""
    return {"status": "ok", "version": "1.0.0"}
