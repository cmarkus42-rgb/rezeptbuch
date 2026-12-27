"""Tests für die Bildzuordnung: Antwort des Modells lesen, Zugang prüfen, Ergebnis merken."""

import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app import anmeldung
from app.routers import symbole as router
from app.services import symbole


def _modell(monkeypatch, antwort):
    gefragt = []
    monkeypatch.setattr(symbole, "ollama_generate", lambda *a, **kw: gefragt.append(a[2]) or antwort)
    return gefragt


def test_nur_bekannte_bilder_und_null(monkeypatch):
    _modell(monkeypatch, '```json\n{"1": "knoblauch", "2": null, "3": "einhorn", "9": "zwiebel"}\n```')
    assert symbole.ordne_zu(["Knobluach", "Blattgold", "Einhorn"], "u", "m") == {"Knobluach": "knoblauch", "Blattgold": None}


def test_kaputtes_zeichen_verdirbt_nur_sein_paar(monkeypatch):
    _modell(monkeypatch, '{"1": "knob\nlauch", "2": "zwiebel"}')
    assert symbole.ordne_zu(["Knoblauch", "Zwibel"], "u", "m") == {"Zwibel": "zwiebel"}


def test_antwort_ohne_paare_ist_ein_fehler(monkeypatch):
    _modell(monkeypatch, "Das kann ich nicht.")
    with pytest.raises(ValueError):
        symbole.ordne_zu(["Salz"], "u", "m")


def test_nur_die_erste_zutat_zaehlt(monkeypatch):
    gefragt = _modell(monkeypatch, '{"1": "essig"}')
    symbole.ordne_zu(["Reisessig oder Limettensaft", "Olivenöl (oder Butter)", "Fond (Kalb oder Lamm)", "Salz\n9. Zucker"], "u", "m")
    assert gefragt[0].splitlines() == ["1. Reisessig", "2. Olivenöl", "3. Fond (Kalb)", "4. Salz 9. Zucker"]


@pytest.fixture
def pocketbase(monkeypatch):
    """PocketBase mit einem bekannten Eintrag; Token „gut“ ist angemeldet."""
    gespeichert = []

    def behandle(request):
        if request.url.path.endswith("auth-refresh"):
            return httpx.Response(200 if request.headers["authorization"] == "gut" else 401, json={})
        if request.method == "GET":
            return httpx.Response(200, json={"items": [{"zutat": "salz", "bild": "salz"}, {"zutat": "blattgold", "bild": ""}], "totalPages": 1})
        gespeichert.append(json.loads(request.content))
        return httpx.Response(200, json={})

    echt = httpx.AsyncClient
    monkeypatch.setattr(anmeldung.httpx, "AsyncClient", lambda **kw: echt(transport=httpx.MockTransport(behandle), **kw))
    return gespeichert


@pytest.mark.parametrize("kopf", [{}, {"Authorization": "falsch"}])
def test_ohne_anmeldung_kein_modell(pocketbase, monkeypatch, kopf):
    monkeypatch.setattr(router, "ordne_zu", lambda *a: pytest.fail("Modell gefragt"))
    assert TestClient(app).post("/api/symbole", json={"zutaten": ["Zwibel"]}, headers=kopf).status_code == 401


def test_fragt_nur_unbekanntes_und_merkt_es(pocketbase, monkeypatch):
    gefragt = []
    monkeypatch.setattr(router, "ordne_zu", lambda z, *a: gefragt.extend(z) or {"zwibel": "zwiebel"})
    antwort = TestClient(app).post("/api/symbole", json={"zutaten": ["Salz", " Blattgold", "Zwibel "]}, headers={"Authorization": "gut"})
    assert antwort.json()["symbole"] == {"salz": "salz", "blattgold": None, "zwibel": "zwiebel"}
    assert gefragt == ["zwibel"]
    assert pocketbase == [{"zutat": "zwibel", "bild": "zwiebel"}]


def test_modell_weg_wird_gemeldet_und_nichts_gemerkt(pocketbase, monkeypatch):
    def weg(*a):
        raise httpx.ConnectError("weg")
    monkeypatch.setattr(router, "ordne_zu", weg)
    assert TestClient(app).post("/api/symbole", json={"zutaten": ["Zwibel"]}, headers={"Authorization": "gut"}).status_code == 503
    assert pocketbase == []
