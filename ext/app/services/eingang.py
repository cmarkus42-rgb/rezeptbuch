"""Liest, was jemand ins Rezeptbuch gibt: PDF, Word, HTML, JSON-LD und Sicherungen anderer Rezept-Apps.

Strukturierte Daten werden direkt zu Entwürfen, alles andere wird Text oder Bild und geht danach ans Sprachmodell.
"""

import base64
import binascii
import io
import json
import re
import zipfile
import zlib
from dataclasses import dataclass, field
from pathlib import PurePosixPath
from typing import Any

import pypdf
import pypdfium2
from bs4 import BeautifulSoup
from defusedxml import ElementTree

from app.models import Entwurf, Ingredient
from app.services.fotos import als_data_uri, oeffne
from app.services.scraper import aus_html, erste_zahl, zutat_aus_zeile

MAX_ENTPACKT = 300 * 1024 * 1024
MAX_SEITEN = 6  # so viele Bildseiten werden abgeschrieben
_BILD = {".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif", ".gif", ".avif", ".bmp", ".tif", ".tiff"}


@dataclass
class Fund:
    rezepte: list[Entwurf] = field(default_factory=list)
    texte: list[str] = field(default_factory=list)
    bilder: list[bytes] = field(default_factory=list)
    uebersprungen: int = 0
    entpackt: int = 0  # verbrauchtes Budget, gegen Archive, die sich riesig aufblasen

    def verbrauche(self, bytes_: int) -> None:
        self.entpackt += bytes_
        if self.entpackt > MAX_ENTPACKT:
            raise ValueError("Das Archiv ist entpackt zu groß.")


def lies(name: str, daten: bytes, fund: Fund, tiefe: int = 0) -> None:
    """Ordnet eine Datei nach ihrem Inhalt ein, nicht nach der Endung."""
    if daten[:1024].lstrip().startswith(b"%PDF"):
        _pdf(daten, fund)
    elif daten.startswith(b"PK\x03\x04"):
        _zip(daten, fund, tiefe)
    elif daten.startswith(b"\x1f\x8b"):
        # Stückweise und sofort angerechnet, damit auch ein beschädigtes Archiv sein Budget verbraucht
        entpacker, offen, teile = zlib.decompressobj(31), daten, []
        while not entpacker.eof:
            rest = MAX_ENTPACKT - fund.entpackt
            if rest <= 0:
                raise ValueError("Das Archiv ist entpackt zu groß.")
            happen = min(rest, 1024 * 1024)
            try:
                stueck = entpacker.decompress(offen, happen)
            except zlib.error:
                fund.verbrauche(happen)  # die Arbeit ist getan, auch wenn nichts herauskommt
                raise
            fund.verbrauche(len(stueck))
            teile.append(stueck)
            offen = entpacker.unconsumed_tail
            if not stueck and not offen and not entpacker.eof:
                raise ValueError("Das Archiv ist unvollständig.")
        inhalt = b"".join(teile)
        if tiefe > 3:
            raise ValueError("Das Archiv ist zu tief verschachtelt.")
        lies(name.removesuffix(".gz"), inhalt, fund, tiefe + 1)
    elif PurePosixPath(name.lower()).suffix in _BILD:
        oeffne(daten)  # früh und verständlich scheitern
        fund.bilder.append(daten)
    else:
        lies_text(_dekodiert(daten), fund)


def _dekodiert(daten: bytes) -> str:
    if b"\x00" in daten[:2000] and not daten.startswith((b"\xff\xfe", b"\xfe\xff")):
        raise ValueError("Dieses Dateiformat kenne ich nicht.")
    if daten.startswith((b"\xff\xfe", b"\xfe\xff")):
        return daten.decode("utf-16", "replace")
    try:
        return daten.decode("utf-8-sig")
    except UnicodeDecodeError:
        return daten.decode("cp1252", "replace")


def lies_text(text: str, fund: Fund, url: str = "") -> None:
    kopf = text.lstrip()[:2000].lower()
    if kopf.startswith(("{", "[")):
        try:
            gefunden = [r for d in _rezepte_in(json.loads(text)) if (r := aus_json(d))]
        except json.JSONDecodeError:
            gefunden = []
        if gefunden:
            fund.rezepte += gefunden
            return
    if re.search(r"<(!doctype html|html|head|body|script|div|article)\b", kopf):
        try:
            fund.rezepte.append(Entwurf(**aus_html(text, url).model_dump()))
        except Exception:  # kein Schema auf der Seite: Text ans Sprachmodell
            suppe = BeautifulSoup(text, "html.parser")
            for weg in suppe(["script", "style", "nav", "header", "footer", "noscript"]):
                weg.decompose()
            text = suppe.get_text("\n", strip=True)
        else:
            return
    if text.strip():
        fund.texte.append(text.strip())


# --- Dokumente ---

def _pdf(daten: bytes, fund: Fund) -> None:
    try:
        seiten = pypdf.PdfReader(io.BytesIO(daten)).pages
        text = "\n".join((s.extract_text() or "") for s in list(seiten)[:40]).strip()
        anzahl = len(seiten)
    except Exception as exc:
        raise ValueError("Das PDF lässt sich nicht lesen. Ist es mit einem Passwort geschützt?") from exc
    if len(text) >= 80 * min(anzahl, 3):
        fund.texte.append(text)
        return
    pdf = pypdfium2.PdfDocument(daten)  # eingescannt: Seiten als Bilder
    try:
        for i in range(min(anzahl, MAX_SEITEN)):
            seite = pdf[i]
            puffer = io.BytesIO()
            seite.render(scale=min(3.0, 2600 / max(seite.get_size()))).to_pil().convert("RGB").save(puffer, "JPEG", quality=88)
            fund.bilder.append(puffer.getvalue())
    finally:
        pdf.close()


def _docx(archiv: zipfile.ZipFile, fund: Fund) -> None:
    w = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
    baum = ElementTree.fromstring(archiv.read("word/document.xml"))
    absaetze = []
    for absatz in baum.iter(f"{w}p"):
        teile = [t.text or "" if t.tag == f"{w}t" else "\n" if t.tag == f"{w}br" else "\t" for t in absatz.iter() if t.tag in (f"{w}t", f"{w}br", f"{w}tab")]
        absaetze.append("".join(teile))
    text = "\n".join(absaetze).strip()
    if text:
        fund.texte.append(text)


# --- Sicherungen anderer Apps ---

def _zip(daten: bytes, fund: Fund, tiefe: int) -> None:
    if tiefe > 3:
        raise ValueError("Das Archiv ist zu tief verschachtelt.")
    try:
        archiv = zipfile.ZipFile(io.BytesIO(daten))
        eintraege = [e for e in archiv.infolist() if not e.is_dir() and "__MACOSX" not in e.filename]
        fund.verbrauche(sum(e.file_size for e in eintraege))
        namen = {e.filename for e in eintraege}
        if "word/document.xml" in namen:
            _docx(archiv, fund)
            return
        for e in eintraege:
            pfad = PurePosixPath(e.filename)
            if pfad.suffix.lower() in _BILD:
                continue
            if pfad.suffix.lower() not in {".json", ".paprikarecipe", ".zip", ".html", ".htm"}:
                fund.uebersprungen += 1
                continue
            einzeln = Fund(entpackt=fund.entpackt)
            try:
                lies(e.filename, archiv.read(e), einzeln, tiefe + 1)
            except (ValueError, zlib.error):
                einzeln = Fund(uebersprungen=1, entpackt=einzeln.entpackt)
            fund.entpackt = einzeln.entpackt
            if len(einzeln.rezepte) == 1 and not einzeln.rezepte[0].bild_daten and (bild := _bild_zu(pfad, namen)):
                einzeln.rezepte[0].bild_daten = als_data_uri(archiv.read(bild))
            fund.rezepte += einzeln.rezepte
            fund.uebersprungen += einzeln.uebersprungen + len(einzeln.texte)
        if not fund.rezepte and tiefe == 0:  # ein Ordner voller Fotos
            fund.bilder += [archiv.read(e) for e in eintraege if PurePosixPath(e.filename).suffix.lower() in _BILD][:MAX_SEITEN]
    except (zipfile.BadZipFile, RuntimeError) as exc:  # RuntimeError: verschlüsselt
        raise ValueError("Das Archiv lässt sich nicht öffnen.") from exc


def _bild_zu(pfad: PurePosixPath, namen: set[str]) -> str | None:
    """Bild mit demselben Namen, sonst das Bild im eigenen Ordner, wenn der nur dieses Rezept enthält."""
    nachbarn = [n for n in sorted(namen) if PurePosixPath(n).parent == pfad.parent]
    bilder = [n for n in nachbarn if PurePosixPath(n).suffix.lower() in _BILD]
    gleich = [n for n in bilder if PurePosixPath(n).stem == pfad.stem]
    if gleich:
        return gleich[0]
    allein = len([n for n in nachbarn if n.endswith(".json")]) == 1
    gross = [n for n in bilder if "thumb" not in n.lower()]
    return gross[0] if allein and gross else None


_NAMEN = ("titel", "name", "title")
_ZUTATEN = ("zutaten", "recipeIngredient", "recipe_ingredient", "ingredients")


def _rezepte_in(d: Any) -> list[dict]:
    """Alle Rezepte in beliebig verschachteltem JSON (JSON-LD mit @graph, Listen, Paprika, Mealie, Tandoor)."""
    if isinstance(d, list):
        return [r for e in d for r in _rezepte_in(e)]
    if not isinstance(d, dict):
        return []
    art = d.get("@type")
    schritte_mit_zutaten = any(isinstance(s, dict) and "ingredients" in s for s in _liste(d.get("steps")))
    if "Recipe" in _liste(art) or (any(d.get(n) for n in _NAMEN) and (any(d.get(z) for z in _ZUTATEN) or schritte_mit_zutaten)):
        return [d]
    return [r for v in d.values() if isinstance(v, (dict, list)) for r in _rezepte_in(v)]


def _liste(w: Any) -> list:
    return w if isinstance(w, list) else [] if w in (None, "") else [w]


def _erstes(d: dict, *schluessel: str) -> Any:
    return next((d[s] for s in schluessel if d.get(s)), None)


def _rein(w: Any) -> str:
    text = str(w)
    return re.sub(r"[ \t]+", " ", BeautifulSoup(text, "html.parser").get_text(" ") if "<" in text or "&" in text else text).strip()


def _name(w: Any) -> str:
    return _rein(w.get("name") or w.get("title") or "") if isinstance(w, dict) else _rein(w) if w else ""


def _zeilen(w: Any) -> list[str]:
    return [z for teil in _liste(w) for zeile in str(teil).splitlines() if (z := _rein(zeile))]


def _zutat(z: Any) -> Ingredient | None:
    if not isinstance(z, dict):
        text = _rein(z)
        return zutat_aus_zeile(text) if text else None
    if z.get("zutat"):  # eigene Sicherung
        return Ingredient(**{k: (str(z[k]) if z.get(k) else None) for k in ("menge", "einheit")}, zutat=_rein(z["zutat"]), rohtext=_rein(z.get("rohtext") or z["zutat"]))
    name = _name(z.get("food")) or _rein(z.get("item") or z.get("name") or "")
    zusatz = _rein(z.get("note") or "")
    if not name:
        text = zusatz or _rein(z.get("original_text") or z.get("originalText") or z.get("display") or "")
        return zutat_aus_zeile(text) if text else None
    menge = z.get("quantity") or z.get("amount") or None
    if isinstance(menge, float):
        menge = f"{menge:g}"
    ganz = f"{name}, {zusatz}" if zusatz else name
    einheit = _name(z.get("unit")) or None
    return Ingredient(menge=str(menge) if menge else None, einheit=einheit, zutat=ganz, rohtext=" ".join(filter(None, [str(menge or ""), einheit, ganz])))


def _schritte(w: Any) -> list[str]:
    raus: list[str] = []
    for s in _liste(w):
        if isinstance(s, dict):
            raus += _schritte(_erstes(s, "itemListElement", "text", "instruction", "name"))
        elif isinstance(s, list):
            raus += _schritte(s)
        else:
            raus += [re.sub(r"^\s*(?:Schritt\s*)?\d+[.):]\s+", "", z) for z in _zeilen(s)]
    return [s for s in raus if s]


def aus_json(d: dict) -> Entwurf | None:
    titel = _rein(_erstes(d, *_NAMEN) or "")
    if not titel:
        return None
    zutaten = _erstes(d, *_ZUTATEN)
    if zutaten is None:  # Tandoor führt die Zutaten je Schritt
        zutaten = [z for s in _liste(d.get("steps")) if isinstance(s, dict) for z in _liste(s.get("ingredients"))]
    elif isinstance(zutaten, str):
        zutaten = _zeilen(zutaten)
    schlagworte = [t for s in ("tags", "keywords", "categories", "recipeCategory", "recipeCuisine") for e in _liste(d.get(s)) for t in _name(e).split(",")]
    naehrwerte = d.get("nutrition") if isinstance(d.get("nutrition"), dict) else {}
    quelle = _erstes(d, "quell_url", "source_url", "orgURL", "org_url", "url")
    bild = next(iter(_liste(d.get("image"))), None)
    bild = bild.get("url") if isinstance(bild, dict) else bild
    fotos = [d.get("photo_data")] + [f.get("data") for f in _liste(d.get("photos")) if isinstance(f, dict)]
    return Entwurf(
        titel=titel,
        zutaten=[z for e in _liste(zutaten) if (z := _zutat(e))],
        schritte=_schritte(_erstes(d, "schritte", "recipeInstructions", "recipe_instructions", "directions", "instructions", "steps")),
        tags=list(dict.fromkeys(t.strip() for t in schlagworte if t.strip())),
        portionen=erste_zahl(next(iter(_liste(_erstes(d, "portionen", "recipeYield", "recipe_yield", "servings", "recipeServings", "yield"))), None)),
        kalorien=erste_zahl(d.get("kalorien") or naehrwerte.get("calories")),
        quell_url=quelle if isinstance(quelle, str) and quelle.startswith("http") else None,
        quell_typ="url" if isinstance(quelle, str) and quelle.startswith("http") else "paste",
        bild_url=bild if isinstance(bild, str) and bild.startswith("http") else None,
        bild_daten=next((b for f in fotos if f and (b := _base64_bild(f))), None),
    )


def _base64_bild(text: str) -> str | None:
    try:
        return als_data_uri(base64.b64decode(text))
    except (binascii.Error, ValueError):
        return None
