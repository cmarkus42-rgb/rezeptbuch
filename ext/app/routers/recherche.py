"""Ablage der Warenkunde: vorab recherchiert, gegengelesen und vom Küchenwerkzeug hochgeladen. Ein Sprachmodell ist hier nicht beteiligt."""

import json
import re
from typing import Literal

import httpx
from fastapi import APIRouter, Depends, Header
from pydantic import BaseModel, Field, model_validator

from app.anmeldung import angemeldet
from app.config import settings
from app.routers.diktat import helfer

router = APIRouter(prefix="/api/recherche", tags=["recherche"])

# Teile je Art; „grundrezept“ liegt am Rezept selbst (recipes.lehre), steht hier aber für das Prüfwerkzeug kueche/kochschule.py
TEILE = {
    "zutat": ("wissen", "einkauf", "zubereitung", "tipp"),
    "technik": ("warum", "so", "zeichen", "fehler"),
    "grundrezept": ("kern", "zeichen", "rettung", "weiter", "vorrat"),
}


class Aussage(BaseModel):
    art: str
    text: str = Field(min_length=15, max_length=400)
    zitat: str = Field(min_length=25, max_length=500)
    quelle: int


class Quelle(BaseModel):
    nr: int
    titel: str = Field(min_length=1, max_length=200)
    url: str = Field(pattern=r"^https://", max_length=2000)


class Technik(BaseModel):
    """Was eine Technik über die Aussagen hinaus braucht: Name, Bild und die Wörter, an denen man sie in Schritten erkennt."""
    name: str = Field(min_length=2, max_length=60)
    gruppe: str = Field(pattern=r"^[a-z]{3,20}$")
    bild: str = Field(pattern=r"^[a-z]{2,30}$")
    kurz: str = Field(min_length=15, max_length=140)
    formen: list[str] = Field(min_length=1, max_length=30)
    verwandt: list[str] = Field(default=[], max_length=10)


class Katalogeintrag(BaseModel):
    """Vorab recherchierte und gegengelesene Warenkunde (kueche/warenkunde) oder Technik (kueche/kochschule)."""
    art: Literal["zutat", "technik"] = "zutat"
    thema: str = Field(min_length=2, max_length=80)
    technik: Technik | None = None
    aussagen: list[Aussage] = Field(min_length=1, max_length=20)
    quellen: list[Quelle] = Field(min_length=1, max_length=20)
    gelesen: int = Field(ge=1, le=100)

    @model_validator(mode="after")
    def _jede_mit_quelle(self):
        if {a.quelle for a in self.aussagen} - {q.nr for q in self.quellen}:
            raise ValueError("Aussage ohne Quelle")
        if {a.art for a in self.aussagen} - set(TEILE[self.art]):
            raise ValueError("Teil gibt es nicht")
        if (self.art == "technik") != (self.technik is not None):
            raise ValueError("Angaben zur Technik fehlen oder gehören nicht hierher")
        return self


def norm(thema: str) -> str:
    """Schlüssel einer Zutat; gleich gebaut wie thema() in ui/src/lib/bilderbuch/rechercheText.ts."""
    return re.sub(r"\s+", " ", re.sub(r"[\\\"'„“”‚‘’`]", "", thema)).strip().lower()[:80].strip()


async def _kueche(x_helfer: str = Header("")) -> None:
    await helfer(x_helfer)


@router.put("/katalog", dependencies=[Depends(_kueche)])
async def katalog(eintrag: Katalogeintrag, token: str = Depends(angemeldet)) -> dict:
    """Legt eine Warenkunde oder Technik aus dem Katalog ab und ersetzt, was zu dem Thema da ist. Nur für das Küchenwerkzeug."""
    thema = norm(eintrag.thema)
    werte = {"art": eintrag.art, "thema": thema, "stand": "fertig",
             "ergebnis": {**eintrag.model_dump(exclude={"art", "thema", "technik"}), **(eintrag.technik.model_dump() if eintrag.technik else {}), "von": "katalog"}}
    async with httpx.AsyncClient(base_url=f"{settings.POCKETBASE_URL.rstrip('/')}/api/collections/recherchen", headers={"Authorization": token}, timeout=10.0) as pb:
        antwort = await pb.get("/records", params={"perPage": 1, "filter": f'art = "{eintrag.art}" && thema = {json.dumps(thema, ensure_ascii=False)}'})
        antwort.raise_for_status()
        da = next(iter(antwort.json()["items"]), None)
        antwort = await (pb.patch(f"/records/{da['id']}", json=werte) if da else pb.post("/records", json=werte))
        antwort.raise_for_status()
    return {"id": antwort.json()["id"], "ersetzt": bool(da)}
