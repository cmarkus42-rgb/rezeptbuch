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


class Aussage(BaseModel):
    art: Literal["wissen", "einkauf", "zubereitung", "tipp"]
    text: str = Field(min_length=15, max_length=400)
    zitat: str = Field(min_length=25, max_length=500)
    quelle: int


class Quelle(BaseModel):
    nr: int
    titel: str = Field(min_length=1, max_length=200)
    url: str = Field(pattern=r"^https://", max_length=2000)


class Katalogeintrag(BaseModel):
    """Vorab recherchierte und gegengelesene Warenkunde."""
    thema: str = Field(min_length=2, max_length=80)
    aussagen: list[Aussage] = Field(min_length=1, max_length=20)
    quellen: list[Quelle] = Field(min_length=1, max_length=20)
    gelesen: int = Field(ge=1, le=100)

    @model_validator(mode="after")
    def _jede_mit_quelle(self):
        if {a.quelle for a in self.aussagen} - {q.nr for q in self.quellen}:
            raise ValueError("Aussage ohne Quelle")
        return self


def norm(thema: str) -> str:
    """Schlüssel einer Zutat; gleich gebaut wie thema() in ui/src/lib/bilderbuch/rechercheText.ts."""
    return re.sub(r"\s+", " ", re.sub(r"[\\\"'„“”‚‘’`]", "", thema)).strip().lower()[:80].strip()


async def _kueche(x_helfer: str = Header("")) -> None:
    await helfer(x_helfer)


@router.put("/katalog", dependencies=[Depends(_kueche)])
async def katalog(eintrag: Katalogeintrag, token: str = Depends(angemeldet)) -> dict:
    """Legt eine Warenkunde aus dem Katalog ab und ersetzt, was zu dem Thema da ist. Nur für das Küchenwerkzeug."""
    thema = norm(eintrag.thema)
    werte = {"art": "zutat", "thema": thema, "stand": "fertig", "ergebnis": {**eintrag.model_dump(exclude={"thema"}), "von": "katalog"}}
    async with httpx.AsyncClient(base_url=f"{settings.POCKETBASE_URL.rstrip('/')}/api/collections/recherchen", headers={"Authorization": token}, timeout=10.0) as pb:
        antwort = await pb.get("/records", params={"perPage": 1, "filter": f'art = "zutat" && thema = {json.dumps(thema, ensure_ascii=False)}'})
        antwort.raise_for_status()
        da = next(iter(antwort.json()["items"]), None)
        antwort = await (pb.patch(f"/records/{da['id']}", json=werte) if da else pb.post("/records", json=werte))
        antwort.raise_for_status()
    return {"id": antwort.json()["id"], "ersetzt": bool(da)}
