"""Tests für die Ablage der Warenkunde."""

import asyncio
import json

import httpx
import pytest

from app.main import app
from app.routers import recherche as router

GUT, HELFER = {"Authorization": "gut"}, {"Authorization": "Bearer geheim"}
EINTRAG = {"thema": "Gochujang", "gelesen": 9, "quellen": [{"nr": 1, "titel": "Seite", "url": "https://a.example/x"}],
           "aussagen": [{"art": "tipp", "text": "Die Marinade verbrennt schnell.", "zitat": "the sugar in the sauce burns quickly", "quelle": 1}]}
KUECHE = GUT | {"X-Helfer": "Bearer geheim"}


@pytest.fixture
def dienst(monkeypatch):
    """PocketBase im Speicher."""
    zeilen: dict[str, dict] = {}

    def pocketbase(anfrage: httpx.Request) -> httpx.Response:
        if anfrage.url.path.endswith("auth-refresh"):
            return httpx.Response(200 if anfrage.headers.get("Authorization") == "gut" else 401, json={})
        if anfrage.method == "GET":
            f = anfrage.url.params["filter"]
            return httpx.Response(200, json={"items": [z for z in zeilen.values() if json.dumps(z["thema"], ensure_ascii=False) in f and z["art"] in f]})
        kennung = anfrage.url.path.split("/")[-1] if anfrage.method == "PATCH" else f"r{len(zeilen)}"
        zeilen[kennung] = zeilen.get(kennung, {"id": kennung}) | json.loads(anfrage.content)
        return httpx.Response(200, json=zeilen[kennung])

    echt = httpx.AsyncClient
    weg = httpx.MockTransport(pocketbase)
    monkeypatch.setattr(router.httpx, "AsyncClient", lambda **kw: echt(**{**kw, "transport": weg}))
    monkeypatch.setattr(router.settings, "DIKTAT_TOKEN", "geheim")
    return lambda: echt(transport=httpx.ASGITransport(app), base_url="http://t"), zeilen


@pytest.mark.parametrize("roh,schluessel", [("  Phở   bò ", "phở bò"), ('Lomo "Saltado"', "lomo saltado"), ("a\\b", "ab"), ("x" * 100, "x" * 80)])
def test_schluessel(roh, schluessel):
    assert router.norm(roh) == schluessel


def test_katalog_ersetzt_und_legt_an(dienst):
    kunde, zeilen = dienst
    zeilen["alt"] = {"id": "alt", "art": "zutat", "thema": "gochujang", "stand": "fertig", "ergebnis": {"aussagen": []}, "updated": "2999-01-01 00:00:00.000Z"}

    async def lauf():
        async with kunde() as c:
            assert (await c.put("/api/recherche/katalog", json=EINTRAG, headers=KUECHE)).json() == {"id": "alt", "ersetzt": True}
            assert zeilen["alt"]["ergebnis"]["von"] == "katalog"
            assert not (await c.put("/api/recherche/katalog", json=EINTRAG | {"thema": "Salz"}, headers=KUECHE)).json()["ersetzt"]
    asyncio.run(lauf())
    assert len(zeilen) == 2


@pytest.mark.parametrize("kopf,anders,status", [
    (GUT, {}, 401), (HELFER, {}, 401), ({"X-Helfer": "Bearer geheim"}, {}, 401),
    (KUECHE, {"quellen": [{"nr": 2, "titel": "Seite", "url": "https://a.example/x"}]}, 422),
    (KUECHE, {"quellen": [{"nr": 1, "titel": "Seite", "url": "javascript:alert(1)"}]}, 422),
])
def test_katalog_nur_aus_der_kueche_und_nur_belegt(dienst, kopf, anders, status):
    async def lauf():
        async with dienst[0]() as c:
            assert (await c.put("/api/recherche/katalog", json=EINTRAG | anders, headers=kopf)).status_code == status
    asyncio.run(lauf())
    assert not dienst[1]


TECHNIK = EINTRAG | {"art": "technik", "thema": "Blanchieren", "aussagen": [EINTRAG["aussagen"][0] | {"art": "warum"}],
                     "technik": {"name": "Blanchieren", "gruppe": "garen", "bild": "brokkoli", "kurz": "Kurz garen und kalt stoppen.", "formen": ["blanchier*"]}}


@pytest.mark.parametrize("eintrag,status", [(TECHNIK, 200), (TECHNIK | {"technik": None}, 422), (TECHNIK | {"aussagen": EINTRAG["aussagen"]}, 422), (EINTRAG | {"technik": TECHNIK["technik"]}, 422)])
def test_technik_liegt_neben_der_warenkunde(dienst, eintrag, status):
    async def lauf():
        async with dienst[0]() as c:
            assert (await c.put("/api/recherche/katalog", json=eintrag, headers=KUECHE)).status_code == status
    asyncio.run(lauf())
    if status == 200:
        zeile = dienst[1]["r0"]
        assert (zeile["art"], zeile["thema"], zeile["ergebnis"]["formen"], zeile["ergebnis"]["von"]) == ("technik", "blanchieren", ["blanchier*"], "katalog")
