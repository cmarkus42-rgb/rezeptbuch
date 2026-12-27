"""Tests für den Eingang: Zutatenzeilen, Dokumente, Sicherungen anderer Apps, Fotos, Schutz vor internen Adressen."""

import asyncio
import base64
import gzip
import io
import json
import zipfile
import zlib

import httpx
import pytest
from PIL import Image

from app.anmeldung import angemeldet
from app.main import app
from app.models import Entwurf, ExtractResponse, Recipe
from app.routers import entwurf as router
from app.services import eingang, fotos, netz
from app.services.eingang import Fund, lies, lies_text
from app.services.scraper import erste_zahl, zutat_aus_zeile


def _jpg(farbe="red", groesse=(1200, 900), exif=None) -> bytes:
    puffer = io.BytesIO()
    Image.new("RGB", groesse, farbe).save(puffer, "JPEG", **({"exif": exif} if exif else {}))
    return puffer.getvalue()


def _zipd(dateien: dict) -> bytes:
    puffer = io.BytesIO()
    with zipfile.ZipFile(puffer, "w", zipfile.ZIP_DEFLATED) as z:
        for name, inhalt in dateien.items():
            z.writestr(name, inhalt)
    return puffer.getvalue()


def _lies(name, daten) -> Fund:
    fund = Fund()
    lies(name, daten, fund)
    return fund


def _zutaten(r: Recipe):
    return [(z.menge, z.einheit, z.zutat) for z in r.zutaten]


@pytest.mark.parametrize("zeile,soll", [
    ("500 g Mehl", ("500", "g", "Mehl")),
    ("500g Mehl", ("500", "g", "Mehl")),
    ("1 1/2 cups flour", ("1 1/2", "cups", "flour")),
    ("1½ EL Tamarindenpaste", ("1½", "EL", "Tamarindenpaste")),
    ("½ TL Salz", ("½", "TL", "Salz")),
    ("2-3 Knoblauchzehen", ("2-3", None, "Knoblauchzehen")),
    ("2 Lauchstangen", ("2", None, "Lauchstangen")),
    ("4 Gurken", ("4", None, "Gurken")),
    ("1,5 l Brühe", ("1,5", "l", "Brühe")),
    ("2 Zwiebel(n)", ("2", None, "Zwiebeln")),
    ("1 Zwiebel(n)", ("1", None, "Zwiebel")),
    ("Salz und Pfeffer", (None, None, "Salz und Pfeffer")),
])
def test_zutatenzeile(zeile, soll):
    z = zutat_aus_zeile(zeile)
    assert (z.menge, z.einheit, z.zutat, z.rohtext) == (*soll, zeile)


@pytest.mark.parametrize("text,zahl", [("4-6 Portionen", 4), ("350,5 kcal", 350), ("1.200 kcal", 1200), (["8"], 8), ("viele", None), (None, None)])
def test_erste_zahl(text, zahl):
    assert erste_zahl(text) == zahl


def test_paprika_mit_foto():
    rezept = {"name": "Kimchi-Eintopf", "ingredients": "200 g Kimchi\n1 Block Tofu", "directions": "Kimchi anbraten.\n\nAufgießen.", "servings": "2 bis 3",
              "source_url": "https://example.com/k", "categories": ["Koreanisch"], "photo_data": base64.b64encode(_jpg()).decode()}
    r = _lies("sicherung.paprikarecipes", _zipd({"Kimchi.paprikarecipe": gzip.compress(json.dumps(rezept).encode())})).rezepte[0]
    assert (r.titel, r.portionen, r.schritte, r.tags, r.quell_url) == ("Kimchi-Eintopf", 2, ["Kimchi anbraten.", "Aufgießen."], ["Koreanisch"], "https://example.com/k")
    assert _zutaten(r) == [("200", "g", "Kimchi"), ("1", None, "Block Tofu")]
    assert r.bild_daten.startswith("data:image/jpeg;base64,")


def test_nextcloud_mit_bild_im_ordner():
    ld = {"@type": "Recipe", "name": "Mole &amp; Reis", "recipeYield": 4, "recipeIngredient": ["3 Chilis"], "recipeInstructions": ["Rösten.", "Mahlen."], "keywords": "mexikanisch,scharf"}
    fund = _lies("c.zip", _zipd({"Recipes/Mole/recipe.json": json.dumps(ld), "Recipes/Mole/full.jpg": _jpg(), "Recipes/Mole/thumb.jpg": _jpg("blue"), "Recipes/Tee/recipe.json": json.dumps({**ld, "name": "Tee"})}))
    assert [(r.titel, bool(r.bild_daten)) for r in fund.rezepte] == [("Mole & Reis", True), ("Tee", False)]
    assert fund.rezepte[0].tags == ["mexikanisch", "scharf"]


def test_mealie():
    d = {"name": "Injera", "recipeServings": 6.0, "recipe_ingredient": [{"quantity": 2.0, "unit": {"name": "Tasse"}, "food": {"name": "Teffmehl"}, "note": "gesiebt"}, {"quantity": 0, "unit": None, "food": None, "note": "Salz"}],
         "recipe_instructions": [{"title": "", "text": "Teig ansetzen."}], "tags": [{"name": "afrikanisch"}], "org_url": "https://example.com/i"}
    r = _lies("injera.zip", _zipd({"injera.json": json.dumps(d), "injera.webp": _jpg()})).rezepte[0]
    assert _zutaten(r) == [("2", "Tasse", "Teffmehl, gesiebt"), (None, None, "Salz")]
    assert (r.portionen, r.schritte, r.tags, bool(r.bild_daten)) == (6, ["Teig ansetzen."], ["afrikanisch"], True)


def test_tandoor_zip_in_zip():
    d = {"name": "Ceviche", "servings": 2, "keywords": [{"name": "peruanisch"}], "steps": [
        {"name": "", "instruction": "Fisch würfeln.", "ingredients": [{"amount": 300.0, "unit": {"name": "g"}, "food": {"name": "Wolfsbarsch"}, "note": ""}]},
        {"name": "", "instruction": "Mit Limette mischen.", "ingredients": [{"amount": 5.0, "unit": None, "food": {"name": "Limetten"}, "note": ""}]}]}
    innen = _zipd({"recipe.json": json.dumps(d), "image.jpg": _jpg()})
    r = _lies("export.zip", _zipd({"1.zip": innen})).rezepte[0]
    assert _zutaten(r) == [("300", "g", "Wolfsbarsch"), ("5", None, "Limetten")]
    assert (r.schritte, r.portionen, bool(r.bild_daten)) == (["Fisch würfeln.", "Mit Limette mischen."], 2, True)


HTML = """<!doctype html><html><head><title>x</title><script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage"},
{"@type":"Recipe","name":"Shakshuka","recipeYield":"4-6 servings","recipeIngredient":["1 1/2 cups tomatoes","2 tbsp olive oil"],
"recipeInstructions":[{"@type":"HowToSection","name":"Sauce","itemListElement":[{"@type":"HowToStep","text":"Fry onions."},{"@type":"HowToStep","text":"Add eggs."}]}],
"nutrition":{"calories":"310.5 calories"}}]}</script></head><body><p>hi</p></body></html>"""


def test_quelltext_einer_seite():
    fund = Fund()
    lies_text(HTML, fund, "https://example.com/s")
    r = fund.rezepte[0]
    assert (r.titel, r.portionen, r.kalorien, r.quell_url) == ("Shakshuka", 6, 310, "https://example.com/s")
    assert _zutaten(r) == [("1 1/2", "cups", "tomatoes"), ("2", "tbsp", "olive oil")]
    assert "Fry onions." in r.schritte


def test_seite_ohne_auszeichnung_wird_text():
    fund = _lies("x.html", "<html><body><nav>Menü</nav><h1>Brühe</h1><p>Knochen rösten</p><script>x()</script></body></html>".encode())
    assert fund.texte == ["Brühe\nKnochen rösten"]


def test_word():
    w = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
    xml = f"<w:document {w}><w:body><w:p><w:r><w:t>Zopf</w:t></w:r></w:p><w:p><w:r><w:t>500 g</w:t><w:tab/><w:t>Mehl</w:t></w:r></w:p></w:body></w:document>"
    assert _lies("zopf.docx", _zipd({"word/document.xml": xml})).texte == ["Zopf\n500 g\tMehl"]


def test_eingescanntes_pdf_wird_bild():
    puffer = io.BytesIO()
    Image.new("RGB", (600, 800), "white").save(puffer, "PDF")
    fund = _lies("scan.pdf", puffer.getvalue())
    assert not fund.texte and max(Image.open(io.BytesIO(fund.bilder[0])).size) > 2000


def test_alte_kodierung():
    assert _lies("a.txt", "Käsespätzle".encode("cp1252")).texte == ["Käsespätzle"]


@pytest.mark.parametrize("name,daten", [("x.bin", b"\x00\x01\x02"), ("x.jpg", b"kein bild"), ("x.zip", b"PK\x03\x04kaputt"), ("x.pdf", b"%PDF-kaputt")])
def test_unlesbares_wird_erklaert(name, daten):
    with pytest.raises(ValueError):
        _lies(name, daten)


def test_archivbombe(monkeypatch):
    monkeypatch.setattr(eingang, "MAX_ENTPACKT", 1_000_000)
    for daten in (_zipd({"a.json": b"0" * 2_000_000}), gzip.compress(b"0" * 2_000_000)):
        with pytest.raises(ValueError, match="zu groß"):
            _lies("a.zip", daten)


def test_foto_wird_gedreht_und_in_ausschnitten_gelesen(monkeypatch):
    exif = Image.Exif()
    exif[0x0112] = 6  # Handy hochkant
    bild = fotos.oeffne(_jpg(groesse=(4000, 3000), exif=exif))
    assert bild.size == (3000, 4000)
    assert [max(a.size) for a in fotos.ansichten(bild)] == [1600] + [1612] * 4
    monkeypatch.setattr(fotos, "ollama_generate", lambda *a, images, **kw: f"{len(images)} Bilder")
    assert fotos.abschreiben(_jpg(), "u", "m") == "5 Bilder"
    monkeypatch.setattr(fotos, "ollama_generate", lambda *a, **kw: "KEIN TEXT.")
    assert fotos.abschreiben(_jpg(), "u", "m") == ""


@pytest.mark.parametrize("adresse", ["http://127.0.0.1:8090/x", "http://localhost/x", "http://100.64.0.10/x", "http://192.168.178.1/", "http://169.254.169.254/latest", "http://[::1]/"])
def test_interne_adressen_sind_gesperrt(adresse):
    with pytest.raises(httpx.RequestError), netz.kunde() as k:
        k.get(adresse)


@pytest.fixture
def dienst(monkeypatch):
    app.dependency_overrides[angemeldet] = lambda: "gut"
    gesehen = []

    async def pipeline(anfrage, settings):
        gesehen.append(anfrage)
        return ExtractResponse(status="ok", recipe=Recipe(titel="Aus Text"))

    async def veredle(rezept, settings):
        return rezept.model_copy(update={"tags": ["japanisch"]})

    async def neu(url, pb):
        return url.endswith("/alt"), "abc"

    monkeypatch.setattr(router, "extract_recipe", pipeline)
    monkeypatch.setattr(router, "veredle", veredle)
    monkeypatch.setattr(router, "check_duplicate", neu)
    monkeypatch.setattr(router, "abschreiben", lambda daten, *a: "" if daten == b"gericht" else f"Seite {daten.decode()}")
    monkeypatch.setattr(eingang, "oeffne", lambda daten: None)

    def frage(dateien=(), **felder):
        async def lauf():
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url="http://t") as c:
                return await c.post("/api/entwurf", files=[("dateien", d) for d in dateien] or None, data=felder)
        return asyncio.run(lauf()), gesehen
    yield frage
    app.dependency_overrides.clear()


def test_mehrere_fotos_werden_ein_rezept(dienst):
    antwort, gesehen = dienst([("a.jpg", b"1"), ("b.jpg", b"gericht"), ("c.jpg", b"2")], text="Von Oma")
    assert gesehen[0].text == "Von Oma\n\nSeite 1\n\nSeite 2"
    d = antwort.json()
    assert (d["ohne_text"], d["rezepte"][0]["quell_typ"]) == ([1], "screenshot")


def test_link_und_einzelnes_rezept(dienst):
    antwort, gesehen = dienst(text="https://example.com/r")
    assert gesehen[0].url == "https://example.com/r"
    antwort, _ = dienst(text=HTML, url="https://example.com/neu")
    assert antwort.json()["rezepte"][0]["tags"] == ["japanisch"]
    antwort, _ = dienst(text=HTML, url="https://example.com/alt")
    assert antwort.json() == {"rezepte": [], "vorhanden": "abc", "ohne_text": [], "uebersprungen": 0}


def test_mehrere_rezepte_bleiben_roh(dienst):
    d = json.dumps([{"name": n, "ingredients": ["1 Ei"], "directions": "Kochen."} for n in "AB"]).encode()
    antwort, gesehen = dienst([("b.json", d)])
    assert [r["titel"] for r in antwort.json()["rezepte"]] == ["A", "B"] and not gesehen


def test_absagen(dienst):
    assert dienst()[0].status_code == 422
    assert "kein Text" in dienst([("b.jpg", b"gericht")])[0].json()["detail"]
    assert "höchstens 6" in dienst([(f"{i}.jpg", b"1") for i in range(7)])[0].json()["detail"]


def test_nur_angemeldet():
    async def lauf():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url="http://t") as c:
            return [(await c.post(p, **kw)).status_code for p, kw in (("/api/entwurf", {"data": {"text": "x"}}), ("/api/veredeln", {"json": {"titel": "x"}}))]
    assert asyncio.run(lauf()) == [401, 401]


def test_aufbereitung_behaelt_bild_und_tags(monkeypatch):
    from app import pipeline
    from app.config import settings

    monkeypatch.setattr(pipeline, "translate_recipe", lambda r, *a: r.model_copy(update={"titel": "Ramen, deutsch", "tags": ["verändert"]}))
    r = asyncio.run(pipeline.veredle(Entwurf(titel="Ramen", tags=["japanisch", "reis", "schnell", "quatsch"], bild_daten="data:x"), settings))
    assert isinstance(r, Entwurf)
    assert (r.titel, sorted(r.tags), r.bild_daten) == ("Ramen, deutsch", ["japanisch", "reis", "schnell"], "data:x")


@pytest.mark.parametrize("verbraucht", [0, 1])
def test_gzip_haelt_das_budget_auch_wenn_es_genau_aufgebraucht_ist(monkeypatch, verbraucht):
    monkeypatch.setattr(eingang, "MAX_ENTPACKT", 1000)
    with pytest.raises(ValueError, match="zu groß"):
        eingang.lies("a.gz", gzip.compress(b"x" * 5000), eingang.Fund(entpackt=1000 * verbraucht))


def test_beschaedigtes_gzip_verbraucht_budget_und_abgeschnittenes_endet():
    ganz = gzip.compress(b"x" * 5_000_000)
    fund = eingang.Fund()
    with pytest.raises(zlib.error):
        eingang.lies("a.gz", ganz[:-8] + b"kaputt!!", fund)
    assert fund.entpackt >= 4_000_000
    with pytest.raises(ValueError, match="unvollständig"):
        eingang.lies("a.gz", ganz[:-20], eingang.Fund())


def test_viele_kleine_beschaedigte_gzip_im_zip_verbrauchen_budget(monkeypatch):
    monkeypatch.setattr(eingang, "MAX_ENTPACKT", 5 * 1024 * 1024)
    kaputt = gzip.compress(b"x" * 1000)[:-8] + b"kaputt!!"
    puffer = io.BytesIO()
    with zipfile.ZipFile(puffer, "w") as z:
        for i in range(50):
            z.writestr(f"{i}.paprikarecipe", kaputt)
    aufrufe, echt = [], zlib.decompressobj

    class Gezaehlt:
        def __init__(self, *a):
            self.innen = echt(*a)

        def decompress(self, *a):
            aufrufe.append(1)
            return self.innen.decompress(*a)

        def __getattr__(self, name):
            return getattr(self.innen, name)

    monkeypatch.setattr(eingang.zlib, "decompressobj", Gezaehlt)
    fund = eingang.Fund()
    eingang.lies("a.zip", puffer.getvalue(), fund)
    assert fund.uebersprungen == 50
    assert 0 < len(aufrufe) < 10  # danach wird nichts mehr entpackt
