"""Tests fürs Diktat: Weg der Aufnahme zum Helfer und zurück, Zugänge, Grenzen der Korrektur."""

import asyncio

import httpx
import pytest

from app.anmeldung import angemeldet
from app.main import app
from app.routers import diktat as router
from app.services import diktat


@pytest.fixture
def dienst(monkeypatch):
    monkeypatch.setattr(router, "vermittlung", diktat.Vermittlung())
    monkeypatch.setattr(router, "WARTEN", 0.3)
    monkeypatch.setattr(router.settings, "DIKTAT_TOKEN", "geheim")
    monkeypatch.setattr(router, "berichtige", lambda text, begriffe, *a: f"{text} [{','.join(begriffe)}]")
    app.dependency_overrides[angemeldet] = lambda: "gut"
    yield lambda: httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url="http://t")
    app.dependency_overrides.clear()


HELFER = {"Authorization": "Bearer geheim"}


def test_aufnahme_geht_zum_helfer_und_kommt_als_text_zurueck(dienst):
    async def lauf():
        async with dienst() as c:
            assert (await c.get("/api/diktat/auftrag", headers=HELFER)).status_code == 204
            handy = asyncio.create_task(c.post("/api/diktat", files={"ton": b"TON"}, data={"begriffe": '["Gochujang"]'}))
            auftrag = await c.get("/api/diktat/auftrag", headers=HELFER)
            assert auftrag.content == b"TON"
            nummer = auftrag.headers["X-Auftrag"]
            assert (await c.post(f"/api/diktat/auftrag/{nummer}", json={"text": "weniger Salz"}, headers=HELFER)).status_code == 204
            assert (await handy).json() == {"text": "weniger Salz [Gochujang]"}
            assert (await c.post(f"/api/diktat/auftrag/{nummer}", json={"text": "x"}, headers=HELFER)).status_code == 404
    asyncio.run(lauf())


def test_ohne_helfer_sofort_absage(dienst):
    async def lauf():
        async with dienst() as c:
            assert (await c.post("/api/diktat", files={"ton": b"TON"})).status_code == 503
    asyncio.run(lauf())


@pytest.mark.parametrize("kopf,token", [({}, "geheim"), ({"Authorization": "Bearer falsch"}, "geheim"), ({"Authorization": "Bearer "}, "")])
def test_aufnahmen_bekommt_nur_der_helfer(dienst, monkeypatch, kopf, token):
    monkeypatch.setattr(router.settings, "DIKTAT_TOKEN", token)

    async def lauf():
        async with dienst() as c:
            assert (await c.get("/api/diktat/auftrag", headers=kopf)).status_code == 401
    asyncio.run(lauf())


def test_diktat_nur_angemeldet():
    async def lauf():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url="http://t") as c:
            assert (await c.post("/api/diktat", files={"ton": b"TON"})).status_code == 401
    asyncio.run(lauf())


@pytest.mark.parametrize("antwort,gilt", [
    ("Einen Teelöffel Gochujang nehmen.", "Einen Teelöffel Gochujang nehmen."),
    ("Gerne! Hier ist ein Rezept für Gochujang-Paste mit vielen Schritten.", "Einen Teelöffel Gochoyang nehmen."),
    ("", "Einen Teelöffel Gochoyang nehmen."),
])
def test_korrektur_darf_nur_wenig_aendern(monkeypatch, antwort, gilt):
    monkeypatch.setattr(diktat, "ollama_generate", lambda *a, **kw: antwort)
    assert diktat.berichtige("Einen Teelöffel Gochoyang nehmen.", ["Gochujang"], "u", "m") == gilt


@pytest.mark.parametrize("antwort,gilt", [
    ("Zwiebeln in 2 EL Öl glasig dünsten.", "Zwiebeln in 2 EL Öl glasig dünsten."),
    ("3. Zwiebeln in 2 EL Öl glasig dünsten.", "Zwiebeln in 2 EL Öl glasig dünsten."),
    ("Schalotten in 2 EL Öl glasig dünsten.", "Ähm, die Zwiebeln in zwei Esslöffeln Öl glasig dünsten."),  # steht im Rezept, hat aber niemand gesagt
    ("", "Ähm, die Zwiebeln in zwei Esslöffeln Öl glasig dünsten."),
])
def test_schritt_sagt_nur_was_gesagt_wurde(monkeypatch, antwort, gilt):
    monkeypatch.setattr(diktat, "ollama_generate", lambda *a, **k: antwort)
    assert diktat.als_schritt("Ähm, die Zwiebeln in zwei Esslöffeln Öl glasig dünsten.", ["Schalotten"], "u", "m") == gilt


def test_verhoertes_darf_berichtigt_werden():
    assert diktat._untergeschoben("einen Löffel Gotschu Dschang und Kreuz Kümmel einrühren", "1 EL Gochujang und Kreuzkümmel einrühren.") == []


@pytest.mark.parametrize("art,erwartet", [("text", "roh [A]"), ("schritt", "Schritt"), ("rezept", "roh")])
def test_art_bestimmt_die_nachbearbeitung(dienst, monkeypatch, art, erwartet):
    monkeypatch.setattr(router, "als_schritt", lambda *a: "Schritt")

    async def lauf():
        async with dienst() as c:
            await c.get("/api/diktat/auftrag", headers=HELFER)
            handy = asyncio.create_task(c.post("/api/diktat", files={"ton": b"TON"}, data={"begriffe": '["A"]', "art": art}))
            nummer = (await c.get("/api/diktat/auftrag", headers=HELFER)).headers["X-Auftrag"]
            await c.post(f"/api/diktat/auftrag/{nummer}", json={"text": "roh"}, headers=HELFER)
            assert (await handy).json() == {"text": erwartet}
    asyncio.run(lauf())
