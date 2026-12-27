"""Ordnet Zutatentexten ein Piktogramm zu. Bildnamen: app/data/symbole.json (ui/scripts/symbole.mjs)."""

import json
import re
from pathlib import Path

from app.services.ollama_client import ollama_generate

_APP = Path(__file__).parent.parent
BILDER: dict[str, str] = json.loads((_APP / "data" / "symbole.json").read_text(encoding="utf-8"))
_SYSTEM = (_APP / "prompts" / "symbole.txt").read_text(encoding="utf-8").format(
    bilder="\n".join(f"{name}: {hinweis}" if hinweis else name for name, hinweis in BILDER.items())
)
_JE_ANFRAGE = 25


def norm(text: str) -> str:
    """Schlüssel im Bildwörterbuch; gleich gebaut wie norm() in ui/src/lib/bilderbuch/rezept.ts."""
    return re.sub(r"\s+", " ", text).strip().lower()[:200]


def _kern(text: str) -> str:
    """Nur die erste Zutat: „Reisessig oder Limettensaft“ und „Olivenöl (oder Butter)“ enden vor dem „oder“."""
    text = " ".join(text.split())  # Nutzertext bleibt eine Zeile der Liste
    kern = re.split(r"\s*\(\s*oder\b|\s+oder\s+", text, maxsplit=1)[0]
    return kern + ")" if kern.count("(") > kern.count(")") else kern


def ordne_zu(zutaten: list[str], url: str, model: str, token: str = "") -> dict[str, str | None]:
    """Fragt das Sprachmodell. None heißt: kein passendes Bild. Zutaten ohne Antwort fehlen im Ergebnis."""
    ergebnis: dict[str, str | None] = {}
    for i in range(0, len(zutaten), _JE_ANFRAGE):
        teil = zutaten[i : i + _JE_ANFRAGE]
        prompt = "\n".join(f"{n}. {_kern(z)}" for n, z in enumerate(teil, 1))
        roh = ollama_generate(url, model, prompt, system=_SYSTEM, token=token, timeout=60.0, think=False)
        # Paar für Paar lesen: ein kaputtes Zeichen soll nicht die ganze Antwort verderben
        paare = re.findall(r'"(\d+)"\s*:\s*(?:(null)|"([a-z0-9]+)")', roh)
        if not paare:
            raise ValueError(f"Keine Zuordnung in der Antwort: {roh[:200]}")
        for nummer, leer, bild in paare:
            if 1 <= int(nummer) <= len(teil) and (leer or bild in BILDER):
                ergebnis[teil[int(nummer) - 1]] = bild or None
    return ergebnis
