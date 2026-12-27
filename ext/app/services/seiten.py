"""Fremde Webseiten lesen und Zitate prüfen, für die Warenkunde.

Begrenzt Größe, Zeit und Aufwand, weil die Seiten beliebig gebaut sein können.
"""

import asyncio
import logging
import re
import time
import unicodedata
import zlib
from urllib.parse import urlsplit

import httpx
from lxml import etree
from w3lib.encoding import html_body_declared_encoding, http_content_type_encoding, read_bom

from app.services import netz

logger = logging.getLogger(__name__)

MAX_BYTES = 3 * 1024 * 1024
WEITERLEITUNGEN = 3
SEITE_BIS = 12.0
LESEN_BIS = 3.0
ELEMENTE = 60_000  # so viele liest das Programm je Seite; gewöhnliche haben wenige Tausend

_BLOECKE = frozenset(["h1", "h2", "h3", "h4", "p", "li", "td", "dd", "blockquote"])
_WEG = frozenset(["script", "style", "nav", "footer", "aside", "form", "noscript", "svg", "iframe", "button", "template"])


class _Leser:
    """Sammelt Absätze beim Durchlesen, ohne einen Baum zu bauen: Der Aufwand wächst nur mit der Länge der Seite."""

    def __init__(self) -> None:
        self.titel: list[str] = []
        self.absaetze: list[str] = []
        self.elemente = self._weg = 0
        self._offen: list[str] = []
        self._text: list[str] = []
        self._im_titel = False
        self._kopf = self._kurz = ""

    def start(self, tag: str, _: object) -> None:
        self.elemente += 1
        if tag in _WEG:
            self._weg += 1
        elif tag == "title":
            self._im_titel = not self.titel
        elif tag in _BLOECKE:
            self._schliesse()
            self._offen.append(tag)
        else:
            self._text.append(" ")

    def end(self, tag: str) -> None:
        if tag in _WEG:
            self._weg -= 1
        elif tag == "title":
            self._im_titel = False
        elif tag in _BLOECKE:
            self._schliesse()
            if self._offen:
                self._offen.pop()
        else:
            self._text.append(" ")

    def data(self, text: str) -> None:
        if self._weg:
            return
        if self._im_titel:
            if len(self.titel) < 50:
                self.titel.append(text[:300])
        elif self._offen:
            self._text.append(text)

    def _schliesse(self) -> None:
        text, self._text = " ".join("".join(self._text).split()), []
        if not text or not self._offen:
            return
        if self._offen[-1][0] == "h":
            self.kurzes_ablegen()
            self._kopf = text[:120]
        elif len(text) < 90:  # kurze Listenpunkte rücken zusammen
            self._kurz = f"{self._kurz} {text}" if self._kurz else self._mit_kopf(text)
            if len(self._kurz) > 400:
                self.kurzes_ablegen()
        else:
            self.kurzes_ablegen()
            self.absaetze.append(self._mit_kopf(text))

    def _mit_kopf(self, text: str) -> str:
        return f"{self._kopf}: {text}" if self._kopf else text

    def kurzes_ablegen(self) -> None:
        if self._kurz:
            self.absaetze.append(self._kurz)
            self._kurz = ""

    def close(self) -> None:
        self._schliesse()
        self.kurzes_ablegen()


# Die Seite nennt ihre Kodierung selbst. Manche, die Python kennt (punycode), brauchen für große Texte Stunden
_KODIERUNG = re.compile(r"utf[-_]?(?:8|16(?:[-_]?[bl]e)?)|cp(?:125\d|932|949)|iso8859[-_]\d+|latin[-_]?1|gb(?:k|2312|18030)|big5(?:hkscs)?|shift_jis|euc_(?:jp|kr)|iso2022_jp|koi8[-_][ru]", re.I)


def _entziffere(html: bytes, art: str) -> str:
    marke, _ = read_bom(html)
    if not marke:
        try:
            return html.decode("utf-8")  # wer so gültig ist, ist es auch, egal was die Seite behauptet
        except UnicodeDecodeError:
            pass
    name = marke or http_content_type_encoding(art) or html_body_declared_encoding(html) or ""
    return html.decode(name if _KODIERUNG.fullmatch(name) else "cp1252", errors="replace")


def seitentext(html: bytes, art: str = "") -> tuple[str, list[str]]:
    """Titel und Absätze einer Seite; Überschriften hängen am folgenden Absatz. ``art`` ist der Content-Type."""
    text, leser, ende = _entziffere(html, art), _Leser(), time.monotonic() + LESEN_BIS
    parser = etree.HTMLParser(target=leser)
    for i in range(0, len(text), 16384):
        parser.feed(text[i : i + 16384])
        if leser.elemente > ELEMENTE or time.monotonic() > ende:  # hört selbst auf: Einen Faden kann niemand anhalten
            break
    leser.close()
    return " ".join("".join(leser.titel).split()), leser.absaetze


def _vergleich(text: str) -> str:
    text = unicodedata.normalize("NFKC", text).lower()
    text = re.sub(r"[‘’‚‛′`´]", "'", re.sub(r"[“”„‟″«»]", '"', re.sub(r"[‐-―−]", "-", text)))
    return re.sub(r"\s+", " ", re.sub(r"[*_#>]", " ", text)).strip(" .…\"'")


def belegt(zitat: str, abschnitt: str) -> bool:
    """Steht das Zitat wörtlich im Abschnitt? Teile mit „…“ dazwischen müssen alle darin stehen, in Folge."""
    z, text, ab = _vergleich(zitat), _vergleich(abschnitt), 0
    if not 25 <= len(z) <= 400:
        return False
    for teil in filter(None, (t.strip() for t in re.split(r"\.\.\.|\[\.\.\.\]", z))):
        stelle = text.find(teil, ab)
        if stelle < 0:
            return False
        ab = stelle + len(teil)
    return True


async def _begrenzt(antwort: httpx.Response) -> bytes | None:
    """Inhalt der Antwort; None, wenn er roh oder entpackt zu groß ist."""
    art = antwort.headers.get("content-encoding", "identity").strip().lower()
    if art not in ("identity", "", "gzip"):  # verlangt war ungepackt; manche packen trotzdem
        return None
    entpacker = zlib.decompressobj(31) if art == "gzip" else None
    roh, daten = 0, bytearray()
    async for stueck in antwort.aiter_raw():
        roh += len(stueck)
        if roh > MAX_BYTES:
            return None
        daten += entpacker.decompress(stueck, MAX_BYTES + 1 - len(daten)) if entpacker else stueck
        if len(daten) > MAX_BYTES:
            return None
        if entpacker and entpacker.eof:
            break
    return bytes(daten)


async def _hole(url: str) -> tuple[str, list[str]] | None:
    """Titel und Absätze; None, wenn die Seite nicht öffentlich, zu groß, zu langsam oder kein HTML ist.

    Das Zeitlimit umfasst alles, auch Verbindungsaufbau, Kopfzeilen und Weiterleitungen, und schließt die Verbindung.
    """
    daten, art = None, ""
    try:
        async with asyncio.timeout(SEITE_BIS), netz.kunde_async(6) as kunde:
            for _ in range(WEITERLEITUNGEN + 1):
                if urlsplit(url).scheme != "https":
                    return None
                # Weiterleitungen selbst verfolgen: Von ihnen zählt nur das Ziel, ihr Inhalt wird nie gelesen
                async with kunde.stream("GET", url, follow_redirects=False, headers={"Accept-Encoding": "identity"}) as antwort:
                    if antwort.has_redirect_location:
                        url = str(antwort.url.join(antwort.headers["location"]))
                        continue
                    if antwort.status_code == 200 and "html" in (art := antwort.headers.get("content-type", "")):
                        daten = await _begrenzt(antwort)
                break
        return await asyncio.to_thread(seitentext, daten, art) if daten else None
    except Exception as exc:  # was eine fremde Seite auch anstellt, es kostet nur diese Seite
        logger.info("%s nicht gelesen (%s)", urlsplit(url).hostname, type(exc).__name__)
        return None
