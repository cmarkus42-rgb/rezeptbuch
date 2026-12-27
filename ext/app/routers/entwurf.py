"""Eingang für neue Rezepte: Link, Text, Fotos, Dokumente und Sicherungen werden zu Entwürfen. Gespeichert wird erst nach Durchsicht."""

import asyncio
import logging
import re

from fastapi import APIRouter, Depends, Form, HTTPException, UploadFile
from pydantic import BaseModel

from app.anmeldung import angemeldet
from app.config import settings
from app.models import Entwurf, ExtractRequest, Recipe
from app.pipeline import extract_recipe, veredle
from app.services import netz
from app.services.dedup import check_duplicate
from app.services.eingang import MAX_SEITEN, Fund, lies, lies_text
from app.services.fotos import abschreiben, als_data_uri

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["entwurf"], dependencies=[Depends(angemeldet)])
MAX_BYTES = 80 * 1024 * 1024


class Entwuerfe(BaseModel):
    rezepte: list[Entwurf] = []  # genau eines: fertig aufbereitet; mehrere: roh, je Rezept noch /api/veredeln
    vorhanden: str | None = None  # Kennung, wenn der Link schon im Buch ist
    ohne_text: list[int] = []  # Fotos ohne Text, also vermutlich das Gericht
    uebersprungen: int = 0


def _absage(text: str, status: int = 422) -> HTTPException:
    return HTTPException(status_code=status, detail=text)


async def _mit_bild(rezept: Recipe) -> Entwurf:
    entwurf = rezept if isinstance(rezept, Entwurf) else Entwurf(**rezept.model_dump())
    if entwurf.bild_url and not entwurf.bild_daten:
        try:
            async with netz.kunde_async() as kunde:
                antwort = await kunde.get(entwurf.bild_url)
            if antwort.status_code == 200:
                entwurf.bild_daten = await asyncio.to_thread(als_data_uri, antwort.content)
        except Exception as exc:  # ohne Bild ist der Entwurf trotzdem brauchbar
            logger.info("Bild nicht geladen: %s", exc)
    return entwurf


async def _ueber_pipeline(anfrage: ExtractRequest) -> Entwuerfe:
    antwort = await extract_recipe(anfrage, settings)
    if antwort.status == "duplicate":
        return Entwuerfe(vorhanden=antwort.existing_id)
    if not antwort.recipe:
        logger.warning("Kein Entwurf: %s %s", antwort.error_type, antwort.message)
        if not settings.ki and antwort.error_type != "unreachable":
            raise _absage("Auf dieser Seite ist kein Rezept so ausgezeichnet, dass es sich ohne KI lesen lässt. Tippe es ab oder nimm eine andere Quelle.")
        raise _absage({
            "unreachable": "Die Seite ist nicht erreichbar. Kopiere den Text der Seite und füge ihn hier ein.",
            "instagram_login_wall": "Instagram zeigt den Beitrag nur Angemeldeten. Nimm ein Bildschirmfoto davon.",
        }.get(antwort.error_type or "", "Darin habe ich kein Rezept gefunden."))
    return Entwuerfe(rezepte=[await _mit_bild(antwort.recipe)])


@router.post("/entwurf", response_model=Entwuerfe)
async def entwurf(dateien: list[UploadFile] = [], text: str = Form(""), url: str = Form(""), gesprochen: bool = Form(False)) -> Entwuerfe:
    text = text.strip()
    if not dateien and re.fullmatch(r"https?://\S+", text):
        text, url = "", text
    if url and not text and not dateien:
        return await _ueber_pipeline(ExtractRequest(url=url))

    if url:
        doppelt, kennung = await check_duplicate(url, settings.POCKETBASE_URL)
        if doppelt:
            return Entwuerfe(vorhanden=kennung)
    fund, gelesen = Fund(), 0
    try:
        for d in dateien:
            daten = await d.read(MAX_BYTES - gelesen + 1)
            gelesen += len(daten)
            if gelesen > MAX_BYTES:
                raise _absage("Zusammen ist das zu groß. Bitte höchstens 80 MB auf einmal.", 413)
            await asyncio.to_thread(lies, d.filename or "", daten, fund)
        if text:
            await asyncio.to_thread(lies_text, text, fund, url)
    except ValueError as exc:
        raise _absage(str(exc)) from exc
    if len(fund.bilder) > MAX_SEITEN:
        raise _absage(f"Bitte höchstens {MAX_SEITEN} Fotos für ein Rezept.")

    if len(fund.rezepte) > 1:
        return Entwuerfe(rezepte=fund.rezepte, uebersprungen=fund.uebersprungen + len(fund.texte))
    if fund.rezepte:
        einzeln = fund.rezepte[0]
        if url:
            einzeln.quell_url, einzeln.quell_typ = url, "url"
        if einzeln.quell_url:
            doppelt, kennung = await check_duplicate(einzeln.quell_url, settings.POCKETBASE_URL)
            if doppelt:
                return Entwuerfe(vorhanden=kennung)
        return Entwuerfe(rezepte=[await _mit_bild(await _veredelt(einzeln))])

    if not settings.ki and (fund.bilder or fund.texte):
        raise _absage("Fotos und freien Text liest eine KI, und in diesem Rezeptbuch ist keine eingerichtet. Links zu Rezeptseiten, Sicherungen anderer Rezept-Apps und das Eintippen gehen auch so.")
    ohne_text = []
    for i, bild in enumerate(fund.bilder):
        try:
            seite = await asyncio.to_thread(abschreiben, bild, *settings.foto)
        except Exception as exc:
            logger.error("Foto nicht gelesen: %s", exc)
            raise _absage("Das Lesen der Fotos ist gerade nicht möglich. Bitte später noch einmal.", 503) from exc
        if seite:
            fund.texte.append(seite)
        else:
            ohne_text.append(i)
    if not fund.texte:
        raise _absage("Auf den Fotos steht kein Text. Fotografiere das Rezept selbst." if fund.bilder else "Bitte gib einen Link, Text, Fotos oder eine Datei an.")
    ergebnis = await _ueber_pipeline(ExtractRequest(text="\n\n".join(fund.texte)[:40_000], gesprochen=gesprochen))
    ergebnis.ohne_text = ohne_text
    for r in ergebnis.rezepte:
        r.quell_typ = "url" if url else "screenshot" if fund.bilder else "paste"
        r.quell_url = url or None
    return ergebnis


async def _veredelt(rezept: Entwurf) -> Entwurf:
    try:
        fertig = await veredle(rezept, settings)
    except Exception as exc:
        logger.error("Entwurf nicht aufbereitet: %s", exc)
        raise _absage("Das Übersetzen ist gerade nicht möglich. Bitte später noch einmal.", 503) from exc
    return fertig if isinstance(fertig, Entwurf) else Entwurf(**fertig.model_dump())


@router.post("/veredeln", response_model=Entwurf)
async def veredeln(rezept: Entwurf) -> Entwurf:
    """Tags, Übersetzung und Maße für ein Rezept aus einer Sicherung."""
    return await _mit_bild(await _veredelt(rezept))
