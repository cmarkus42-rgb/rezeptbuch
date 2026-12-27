"""Diktat vom Handy: Aufnahme annehmen, vom Helfer erkennen lassen, verhörte Zutaten berichtigen."""

import asyncio
import json
import logging
import secrets
from typing import Literal

import httpx
from fastapi import APIRouter, Depends, Form, Header, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel

from app.anmeldung import angemeldet
from app.config import settings
from app.services.diktat import Vermittlung, als_schritt, berichtige, erkenne

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/diktat", tags=["diktat"])
vermittlung = Vermittlung()
MAX_BYTES = 8 * 1024 * 1024
WARTEN = 25.0


class Text(BaseModel):
    text: str


@router.post("", response_model=Text, dependencies=[Depends(angemeldet)])
async def diktat(ton: UploadFile, begriffe: str = Form("[]"), art: Literal["text", "schritt", "rezept"] = Form("text")) -> Text:
    """art: „text“ berichtigt nur Verhörtes, „schritt“ formt einen Rezeptschritt, „rezept“ bleibt roh fürs Zerlegen danach."""
    daten = await ton.read(MAX_BYTES + 1)
    if not daten or len(daten) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="Die Aufnahme ist leer oder zu lang.")
    if not settings.SPRACHE_URL and not vermittlung.helfer_da:
        raise HTTPException(status_code=503, detail="Die Spracherkennung ist gerade nicht erreichbar.")
    try:
        text = (await (erkenne(daten, ton.content_type or "") if settings.SPRACHE_URL else vermittlung.uebergib(daten))).strip()
    except (TimeoutError, httpx.TimeoutException, asyncio.QueueFull) as exc:
        raise HTTPException(status_code=503, detail="Die Spracherkennung braucht gerade zu lange.") from exc
    except (httpx.HTTPError, ValueError, KeyError) as exc:
        logger.error("Spracherkennung: %s", exc)
        raise HTTPException(status_code=503, detail="Die Spracherkennung ist gerade nicht erreichbar.") from exc
    if not text:
        raise HTTPException(status_code=422, detail="Es war nichts zu verstehen.")
    if art == "rezept" or not settings.ki:
        return Text(text=text)
    try:
        liste = json.loads(begriffe)
        liste = [b for b in liste if isinstance(b, str)] if isinstance(liste, list) else []
        text = await asyncio.to_thread(als_schritt if art == "schritt" else berichtige, text, liste, settings.LLM_URL, settings.LLM_MODEL, settings.LLM_TOKEN)
    except Exception as exc:  # lieber das Gehörte als gar nichts
        logger.warning("Diktat nicht berichtigt: %s", exc)
    return Text(text=text)


async def helfer(authorization: str = Header("")) -> None:
    soll = f"Bearer {settings.DIKTAT_TOKEN}"
    if not settings.DIKTAT_TOKEN or not secrets.compare_digest(authorization.encode(), soll.encode()):
        raise HTTPException(status_code=401, detail="Nur für den Helfer.")


@router.get("/auftrag", dependencies=[Depends(helfer)])
async def auftrag() -> Response:
    """Wartet auf eine Aufnahme; 204, wenn in der Zeit keine kam."""
    naechster = await vermittlung.naechster(WARTEN)
    if naechster is None:
        return Response(status_code=204)
    nummer, ton = naechster
    return Response(ton, media_type="application/octet-stream", headers={"X-Auftrag": nummer})


@router.post("/auftrag/{nummer}", dependencies=[Depends(helfer)], status_code=204)
async def ergebnis(nummer: str, text: Text) -> None:
    if not vermittlung.fertig(nummer, text.text):
        raise HTTPException(status_code=404, detail="Darauf wartet niemand mehr.")
