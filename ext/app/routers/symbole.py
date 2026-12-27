"""Bildwörterbuch: Zutatentexte einem Piktogramm zuordnen und das Ergebnis für alle merken."""

import asyncio
import logging

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.anmeldung import angemeldet
from app.config import settings
from app.services.symbole import norm, ordne_zu

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["symbole"])


class SymboleRequest(BaseModel):
    zutaten: list[str] = Field(max_length=60)


class SymboleResponse(BaseModel):
    symbole: dict[str, str | None]  # Schlüssel wie norm(); None: kein passendes Bild


@router.post("/symbole", response_model=SymboleResponse)
async def symbole(request: SymboleRequest, token: str = Depends(angemeldet)) -> SymboleResponse:
    gefragt = {norm(z) for z in request.zutaten} - {""}
    async with httpx.AsyncClient(
        base_url=f"{settings.POCKETBASE_URL.rstrip('/')}/api/collections",
        headers={"Authorization": token},
        timeout=10.0,
    ) as pb:
        bekannt: dict[str, str | None] = {}
        seite = seiten = 1
        while seite <= seiten:
            antwort = await pb.get("/symbole/records", params={"perPage": 500, "page": seite, "fields": "zutat,bild"})
            antwort.raise_for_status()
            daten = antwort.json()
            bekannt |= {s["zutat"]: s["bild"] or None for s in daten["items"]}
            seite, seiten = seite + 1, daten["totalPages"]

        neu: dict[str, str | None] = {}
        if offen := sorted(gefragt - bekannt.keys()):
            try:
                neu = await asyncio.to_thread(ordne_zu, offen, settings.LLM_URL, settings.LLM_MODEL, settings.LLM_TOKEN)
            except Exception as exc:
                logger.warning("Bildzuordnung fehlgeschlagen: %s", exc)
                raise HTTPException(status_code=503, detail="Das Sprachmodell antwortet gerade nicht.") from exc
            for zutat, bild in neu.items():
                gespeichert = await pb.post("/symbole/records", json={"zutat": zutat, "bild": bild or ""})
                if gespeichert.status_code != 200:  # meist: jemand war im selben Moment schneller
                    logger.warning("Bild zu %r nicht gespeichert: %s", zutat, gespeichert.text[:200])
    alle = bekannt | neu
    return SymboleResponse(symbole={z: alle[z] for z in sorted(gefragt) if z in alle})
