"""Diktat. Mit SPRACHE_URL fragt der Server die Spracherkennung selbst.

Erreicht er sie nicht, etwa weil sie zu Hause läuft, holt sich ein Helfer von dort die Aufnahmen ab.

Der Helfer (ein Programm auf dem Rechner mit der Spracherkennung) fragt wartend nach Aufträgen und schickt den Text zurück. Aufnahmen
liegen nur im Arbeitsspeicher, bis sie erkannt sind. Setzt einen einzelnen Serverprozess voraus.
"""

import asyncio
import difflib
import re
import secrets
import time
from typing import Any

import httpx

from app.config import settings
from app.services.ollama_client import ollama_generate

ERKENNEN_BIS = 120.0  # Sekunden; ein ganzes Rezept sind bis zu fünf Minuten Ton
_HELFER_GILT = 40.0  # so lange nach der letzten Nachfrage gilt der Helfer als da

_KORREKTUR = """Du korrigierst Diktate aus der Küche. Die Spracherkennung verhört sich bei Lebensmitteln und Fachwörtern.
Berichtige nur falsch erkannte Wörter und Satzzeichen. Formuliere nichts um, lass nichts weg, füge nichts hinzu, beantworte nichts.
Ein Wort, das es gibt und das in den Satz passt, bleibt immer stehen, auch wenn das Rezept etwas anderes nennt: Wer „Hähnchen“ sagt, meint Hähnchen, auch wenn im Rezept Pute steht.
Nur wenn ein Wort keinen Sinn ergibt oder es nicht gibt, ersetze es durch das ähnlich klingende richtige. Oft ist das eines aus dem Rezept: {begriffe}
Antworte nur mit dem berichtigten Text."""


async def erkenne(ton: bytes, typ: str) -> str:
    """Aufnahme an einen Dienst mit OpenAI-Schnittstelle geben. Die Endung verrät ihm das Format."""
    endung = "mp4" if "mp4" in typ else "ogg" if "ogg" in typ else "webm"
    async with httpx.AsyncClient(timeout=httpx.Timeout(ERKENNEN_BIS, connect=5.0)) as client:
        antwort = await client.post(
            f"{settings.SPRACHE_URL.rstrip('/')}/audio/transcriptions",
            headers={"Authorization": f"Bearer {settings.SPRACHE_TOKEN}"} if settings.SPRACHE_TOKEN else {},
            data={"model": settings.SPRACHE_MODEL, "language": "de", "response_format": "json"},
            files={"file": (f"diktat.{endung}", ton, typ.split(";")[0] or "audio/webm")},
        )
        antwort.raise_for_status()
        return antwort.json()["text"]


class Vermittlung:
    def __init__(self) -> None:
        self._wartend: asyncio.Queue[tuple[str, Any]] = asyncio.Queue(maxsize=5)
        self._offen: dict[str, asyncio.Future[Any]] = {}
        self._zuletzt = float("-inf")

    @property
    def helfer_da(self) -> bool:
        return time.monotonic() - self._zuletzt < _HELFER_GILT

    async def uebergib(self, auftrag: Any) -> Any:
        """Übergibt den Auftrag und wartet auf das Ergebnis; TimeoutError oder QueueFull, wenn es stockt."""
        nummer = secrets.token_urlsafe(12)
        self._offen[nummer] = asyncio.get_running_loop().create_future()
        try:
            self._wartend.put_nowait((nummer, auftrag))
            return await asyncio.wait_for(self._offen[nummer], ERKENNEN_BIS)
        finally:
            del self._offen[nummer]

    async def naechster(self, warten: float) -> tuple[str, Any] | None:
        self._zuletzt = time.monotonic()
        ende = self._zuletzt + warten
        while (rest := ende - time.monotonic()) > 0:
            try:
                nummer, auftrag = await asyncio.wait_for(self._wartend.get(), rest)
            except TimeoutError:
                break
            if nummer in self._offen:  # sonst hat das Handy inzwischen aufgegeben
                return nummer, auftrag
        self._zuletzt = time.monotonic()
        return None

    def fertig(self, nummer: str, ergebnis: Any) -> bool:
        self._zuletzt = time.monotonic()
        zusage = self._offen.get(nummer)
        if zusage is None or zusage.done():
            return False
        zusage.set_result(ergebnis)
        return True


_SCHRITT = """Jemand spricht einen Zubereitungsschritt eines Kochrezepts neu ein. Mach daraus den Text dieses Schritts.
Kurze, vollständige Sätze im Infinitiv ("Zwiebeln fein hacken."). Füllwörter und Versprecher weg, bei Selbstkorrekturen gilt das zuletzt Gesagte.
Alle Mengen, Zeiten, Temperaturen und Hinweise bleiben, Zahlen als Ziffern ("10 Minuten", "2 EL", "180 °C"). Erfinde nichts dazu.
Ein Wort, das es gibt und das in den Satz passt, bleibt stehen, auch wenn das Rezept etwas anderes nennt: Wer „Hähnchen“ sagt, meint Hähnchen, auch wenn im Rezept Pute steht.
Nur wenn ein Wort keinen Sinn ergibt oder es nicht gibt, ersetze es durch das ähnlich klingende richtige. Oft ist das eines aus dem Rezept: {begriffe}
Antworte nur mit dem Text des Schritts, ohne Nummer und ohne Anführungszeichen."""


def _liste(begriffe: list[str]) -> str:
    return ", ".join(" ".join(b.split())[:80] for b in begriffe[:60]) or "(keine Angabe)"


def _untergeschoben(gesagt: str, neu: str) -> list[str]:
    """Hauptwörter, die nach nichts Gesagtem klingen: „Schalotten“, wo jemand „Zwiebeln“ gesagt hat."""
    worte = re.findall(r"\w+", gesagt.lower())
    worte += [a + b for a, b in zip(worte, worte[1:])]  # „Gotsche Dschang“ für Gochujang
    return [w for w in re.findall(r"\b[A-ZÄÖÜ]\w{4,}", neu)
            if max((difflib.SequenceMatcher(None, w.lower(), g).ratio() for g in worte), default=0) < 0.5]


def als_schritt(text: str, begriffe: list[str], url: str, model: str, token: str = "") -> str:
    """Frei Gesprochenes als Rezeptschritt. Kommt etwas dazu, das niemand gesagt hat, gilt das Gehörte."""
    neu = ollama_generate(url, model, text, system=_SCHRITT.format(begriffe=_liste(begriffe)), token=token, timeout=20.0).strip().strip('"„“')
    neu = re.sub(r"^\s*(?:Schritt\s*)?\d+[.):]\s+", "", neu)
    if not neu or len(neu) > len(text) * 1.5 + 40 or _untergeschoben(text, neu):
        return berichtige(text, begriffe, url, model, token)
    return neu


def berichtige(text: str, begriffe: list[str], url: str, model: str, token: str = "") -> str:
    """Verhörte Zutaten richtigstellen. Weicht die Antwort zu weit ab, gilt das Gehörte."""
    neu = ollama_generate(url, model, text, system=_KORREKTUR.format(begriffe=_liste(begriffe)), token=token, timeout=12.0, think=False).strip()
    gleich = difflib.SequenceMatcher(None, text.lower(), neu.lower()).ratio()
    return neu if neu and gleich >= 0.8 else text
