import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import __version__
from app.config import settings
from app.routers.diktat import router as diktat_router
from app.routers.entwurf import router as entwurf_router
from app.routers.bausteine import router as bausteine_router
from app.routers.extract import router as extract_router
from app.routers.recherche import router as recherche_router
from app.routers.symbole import router as symbole_router

app = FastAPI(title="Rezeptbuch: Rezepte lesen", version=__version__)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(extract_router)
app.include_router(symbole_router)
app.include_router(diktat_router)
app.include_router(entwurf_router)
app.include_router(bausteine_router)
app.include_router(recherche_router)


@app.get("/api/koennen")
async def koennen() -> dict[str, bool]:
    """Was der Betreiber eingerichtet hat. Die Seite bietet nur an, was es gibt."""
    return {"ki": settings.ki, "diktat": bool(settings.SPRACHE_URL or settings.DIKTAT_TOKEN)}


async def _antwortet(url: str, token: str) -> bool:
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            return (await client.get(url, headers={"Authorization": f"Bearer {token}"} if token else {})).status_code == 200
    except Exception:
        return False


@app.get("/api/health")
async def health():
    """„degraded“: Etwas Eingetragenes antwortet nicht. Was nicht eingetragen ist, fehlt auch nicht (null)."""
    ollama = await _antwortet(f"{settings.OLLAMA_URL.rstrip('/')}/api/tags", settings.OLLAMA_TOKEN) if settings.OLLAMA_URL else None
    llm = await _antwortet(f"{settings.LLM_URL.rstrip('/')}/models", settings.LLM_TOKEN) if settings.LLM_URL else None
    return {"status": "degraded" if False in (ollama, llm) else "ok", "service": "rezeptbuch-ext", "version": __version__, "ollama": ollama, "llm": llm}
