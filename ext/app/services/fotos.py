"""Fotos von Rezepten: drehen, zuschneiden, abschreiben lassen."""

import base64
import io

from PIL import Image, ImageOps, UnidentifiedImageError
from pillow_heif import register_heif_opener

from app.services.ollama_client import ollama_generate

register_heif_opener()
Image.MAX_IMAGE_PIXELS = 60_000_000

_KEIN_TEXT = "KEIN TEXT"
_AUFTRAG = f"""Die Bilder zeigen dieselbe Seite: zuerst ganz, danach vier vergrößerte Ausschnitte, die sich überlappen.
Schreibe den gesamten Text der Seite einmal wörtlich ab, in Lesereihenfolge, Spalte für Spalte. Handschrift auch.
Behalte Zeilen, Mengen und Brüche genau bei. Rate nicht: Was nicht lesbar ist, schreibst du als [unleserlich].
Antworte nur mit dem abgeschriebenen Text. Steht kein Text auf der Seite, antworte mit {_KEIN_TEXT}."""


def oeffne(daten: bytes) -> Image.Image:
    """Bild in richtiger Drehung; ValueError, wenn es keins ist."""
    try:
        return ImageOps.exif_transpose(Image.open(io.BytesIO(daten))).convert("RGB")
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise ValueError("Das Bild lässt sich nicht öffnen.") from exc


def _klein(bild: Image.Image, kante: int) -> Image.Image:
    kopie = bild.copy()
    kopie.thumbnail((kante, kante))
    return kopie


def _jpeg(bild: Image.Image) -> str:
    puffer = io.BytesIO()
    bild.save(puffer, "JPEG", quality=86)
    return base64.b64encode(puffer.getvalue()).decode("ascii")


def als_data_uri(daten: bytes, kante: int = 1400) -> str | None:
    """Verkleinertes Titelbild zum Mitschicken; None, wenn es kein Bild ist."""
    try:
        return f"data:image/jpeg;base64,{_jpeg(_klein(oeffne(daten), kante))}"
    except ValueError:
        return None


def ansichten(bild: Image.Image) -> list[Image.Image]:
    """Ganzes Bild und vier Ausschnitte. Das Modell verkleinert jedes Bild stark; ohne Ausschnitte gehen kleine Mengen verloren."""
    gross = _klein(bild, 2600)
    b, h = gross.size
    rand = 0.62  # jeder Ausschnitt reicht über die Mitte
    ecken = [(x, y) for x in (0, 1 - rand) for y in (0, 1 - rand)]
    return [_klein(bild, 1600)] + [gross.crop((int(x * b), int(y * h), int((x + rand) * b), int((y + rand) * h))) for x, y in ecken]


def abschreiben(daten: bytes, url: str, model: str, token: str = "") -> str:
    """Text einer fotografierten Seite; leer, wenn keiner darauf steht (etwa ein Foto vom Gericht)."""
    bilder = [_jpeg(b) for b in ansichten(oeffne(daten))]
    text = ollama_generate(url, model, _AUFTRAG, token=token, timeout=180.0, images=bilder, think=False).strip()
    return "" if _KEIN_TEXT in text[:40].upper() else text
