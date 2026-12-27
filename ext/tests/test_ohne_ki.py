"""Ein Rezeptbuch ohne KI: Was geht, geht, und der Rest sagt, woran es liegt."""
import asyncio

import httpx
import pytest
from fastapi.testclient import TestClient

from app import pipeline
from app.anmeldung import angemeldet
from app.config import settings
from app.main import app
from app.models import Entwurf
from app.routers import diktat as diktat_router
from app.routers import entwurf as router
from app.services import diktat

SEITE = """<script type="application/ld+json">{"@context":"https://schema.org","@type":"Recipe","name":"Linsensuppe mit Zitrone",
"recipeIngredient":["250 g rote Linsen","1 Zitrone"],"recipeInstructions":["Die Linsen waschen und mit Wasser weich kochen.","Mit Zitrone abschmecken und servieren."]}</script>"""


@pytest.fixture
def dienst(monkeypatch):
    monkeypatch.setattr(settings, "OLLAMA_URL", "")
    app.dependency_overrides[angemeldet] = lambda: "t"
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_koennen(dienst, monkeypatch):
    assert dienst.get("/api/koennen").json() == {"ki": False, "diktat": False}
    monkeypatch.setattr(settings, "SPRACHE_URL", "http://ohr/v1")
    monkeypatch.setattr(settings, "LLM_URL", "http://x/v1")
    assert dienst.get("/api/koennen").json() == {"ki": True, "diktat": True}


def test_gesund_auch_ohne_ki(dienst):
    d = dienst.get("/api/health").json()
    assert (d["status"], d["ollama"], d["llm"]) == ("ok", None, None)


def test_deutsche_seite_geht(dienst, monkeypatch):
    monkeypatch.setattr(pipeline, "validate_url", lambda u: (True, None))
    monkeypatch.setattr(pipeline, "extract_with_scrapers", lambda u: __import__("app.services.scraper", fromlist=["x"]).aus_html(SEITE, u))
    monkeypatch.setattr("app.services.scraper._og_image", lambda u: None)
    r = dienst.post("/api/entwurf", data={"text": "https://example.org/suppe"})
    assert r.status_code == 200 and r.json()["rezepte"][0]["titel"] == "Linsensuppe mit Zitrone"


def test_fremde_sprache_bleibt_stehen():
    e = Entwurf(titel="Lentil soup", schritte=["Wash the lentils and cook them until soft."])
    settings.OLLAMA_URL = ""
    assert asyncio.run(pipeline.veredle(e, settings)).titel == "Lentil soup"


def test_freier_text_und_fotos_sagen_warum(dienst):
    r = dienst.post("/api/entwurf", data={"text": "Zwiebeln schneiden und anbraten"})
    assert r.status_code == 422 and "keine eingerichtet" in r.json()["detail"]


def test_foto_modell_folgt_dem_dienst(monkeypatch):
    monkeypatch.setattr(settings, "OLLAMA_URL", "")
    monkeypatch.setattr(settings, "LLM_URL", "http://x/v1")
    monkeypatch.setattr(settings, "LLM_MODEL", "text")
    assert settings.foto == ("http://x/v1", "text", "")
    monkeypatch.setattr(settings, "LLM_FOTO_MODEL", "sieht")
    assert settings.foto == ("http://x/v1", "sieht", "")


@pytest.fixture
def ohr(monkeypatch):
    gesehen, antwort, echt = [], {"r": httpx.Response(200, json={"text": " Zwiebeln hacken "})}, httpx.AsyncClient

    def behandle(r):
        gesehen.append((str(r.url), r.headers.get("authorization"), r.read()))
        return antwort["r"]

    monkeypatch.setattr(settings, "SPRACHE_URL", "http://ohr/v1/")
    monkeypatch.setattr(settings, "SPRACHE_TOKEN", "geheim")
    monkeypatch.setattr(diktat.httpx, "AsyncClient", lambda **k: echt(transport=httpx.MockTransport(behandle), **k))
    return gesehen, antwort


def test_eigene_spracherkennung(dienst, ohr):
    r = dienst.post("/api/diktat", files={"ton": ("diktat", b"ton", "audio/mp4")})
    assert r.json() == {"text": "Zwiebeln hacken"}  # ohne KI roh, wie gehört
    url, auth, inhalt = ohr[0][0]
    assert (url, auth) == ("http://ohr/v1/audio/transcriptions", "Bearer geheim")
    assert b'filename="diktat.mp4"' in inhalt and b"whisper-1" in inhalt


def test_spracherkennung_gestoert(dienst, ohr):
    ohr[1]["r"] = httpx.Response(500)
    assert dienst.post("/api/diktat", files={"ton": ("diktat", b"ton", "audio/webm")}).status_code == 503


def test_autotag_nimmt_nur_kennungen(dienst):
    assert dienst.post("/api/autotag", json={"recipe_id": "../../../ki/x"}).status_code == 422


def test_menge_als_zahl():
    from app.models import Ingredient
    assert [Ingredient(menge=m, zutat="Mehl", rohtext="").menge for m in (1, 1.5, "1/2", None)] == ["1", "1.5", "1/2", None]


def test_beispielmenue_ist_fertig_zerlegt():
    """Die mitgelieferten Bausteine passen zu den Beispielrezepten; sonst rechnete die KI sie neu, und ohne KI fehlte der Ablaufplan."""
    import json
    from pathlib import Path

    from app.services.bausteine import pruefe, stand
    d = json.loads((Path(__file__).parents[2] / "store/beispiele.json").read_text(encoding="utf-8"))
    for _, nr in d["menues"][0]["gaenge"]:
        b = d["rezepte"][nr]
        rezept = {**b, "zutaten": [{"menge": m or None, "einheit": e or None, "zutat": z} for m, e, z in b["zutaten"]]}
        assert pruefe(rezept, b["bausteine"]) == ([], []) and b["stand"] == stand(rezept), b["titel"]
