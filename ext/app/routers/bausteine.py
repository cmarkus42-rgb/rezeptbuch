"""Bausteine für Ablaufpläne: einmal je Rezeptstand zerlegen, danach für alle aus der Datenbank."""

import asyncio
import logging

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.anmeldung import angemeldet
from app.config import settings
from app.services.bausteine import stand, zerlege

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["bausteine"])
_schloss: dict[str, asyncio.Lock] = {}  # dasselbe Rezept nicht zweimal gleichzeitig rechnen


class BausteineRequest(BaseModel):
    rezept: str = Field(pattern=r"^[a-z0-9]{15}$")


class BausteineResponse(BaseModel):
    teile: list[dict]
    maengel: list[str]


@router.post("/bausteine", response_model=BausteineResponse)
async def bausteine(request: BausteineRequest, token: str = Depends(angemeldet)) -> BausteineResponse:
    async with (
        _schloss.setdefault(request.rezept, asyncio.Lock()),
        httpx.AsyncClient(
            base_url=f"{settings.POCKETBASE_URL.rstrip('/')}/api/collections", headers={"Authorization": token}, timeout=10.0
        ) as pb,
    ):
        antwort = await pb.get(f"/recipes/records/{request.rezept}")
        if antwort.status_code == 404:
            raise HTTPException(status_code=404, detail="Dieses Rezept gibt es nicht mehr.")
        antwort.raise_for_status()
        rezept = antwort.json()
        if not rezept.get("schritte"):
            raise HTTPException(status_code=422, detail="Das Rezept hat keine Schritte.")
        jetzt = stand(rezept)

        antwort = await pb.get("/bausteine/records", params={"filter": f'rezept="{request.rezept}"', "perPage": 1})
        antwort.raise_for_status()
        alt = next(iter(antwort.json()["items"]), None)
        if alt and alt["stand"] == jetzt:
            return BausteineResponse(teile=alt["teile"], maengel=alt["maengel"] or [])

        if not settings.ki:
            raise HTTPException(status_code=501, detail="Zum Zerlegen in Schritte braucht das Rezeptbuch eine KI, und hier ist keine eingerichtet.")
        try:
            teile, maengel = await asyncio.to_thread(zerlege, rezept, settings.LLM_URL, settings.LLM_MODEL, settings.LLM_TOKEN)
        except Exception as exc:
            logger.warning("Zerlegen von %s fehlgeschlagen: %s", request.rezept, exc)
            raise HTTPException(status_code=503, detail="Das Rezept ließ sich gerade nicht in Schritte zerlegen.") from exc
        daten = {"rezept": request.rezept, "stand": jetzt, "teile": teile, "maengel": maengel}
        gespeichert = await (pb.patch(f"/bausteine/records/{alt['id']}", json=daten) if alt else pb.post("/bausteine/records", json=daten))
        if gespeichert.status_code != 200:
            logger.warning("Bausteine zu %s nicht gespeichert: %s", request.rezept, gespeichert.text[:200])
        return BausteineResponse(teile=teile, maengel=maengel)
