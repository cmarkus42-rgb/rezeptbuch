"""Tests für Abrufe fremder Adressen und den Schutz der Endpunkte."""

import socket

import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services import netz


def _loest_auf(monkeypatch, *antworten):
    """Jeder Aufruf von getaddrinfo bekommt die nächste Antwort."""
    reihe = iter(antworten)
    monkeypatch.setattr(netz.socket, "getaddrinfo", lambda *a, **k: [(socket.AF_INET, 1, 6, "", (ip, 0)) for ip in next(reihe)])


@pytest.mark.parametrize("ip", ["127.0.0.1", "10.0.0.5", "192.168.178.40", "100.64.0.11", "169.254.169.254", "::1", "::ffff:127.0.0.1", "fd00::1", "224.0.0.1"])
def test_interne_adressen_gesperrt(monkeypatch, ip):
    _loest_auf(monkeypatch, [ip])
    with pytest.raises(netz.NichtOeffentlich):
        netz._gezielt(httpx.Request("GET", "https://rezept.example/"))


def test_eine_interne_unter_mehreren_genuegt(monkeypatch):
    _loest_auf(monkeypatch, ["93.184.215.14", "10.0.0.5"])
    with pytest.raises(netz.NichtOeffentlich):
        netz._gezielt(httpx.Request("GET", "https://rezept.example/"))


def test_verbindet_mit_der_geprueften_adresse(monkeypatch):
    _loest_auf(monkeypatch, ["93.184.215.14"], ["127.0.0.1"])  # beim zweiten Mal käme die interne Adresse
    ziel = netz._gezielt(httpx.Request("GET", "https://rezept.example/suppe?a=1"))
    assert str(ziel.url) == "https://93.184.215.14/suppe?a=1"
    assert ziel.headers["host"] == "rezept.example"
    assert ziel.extensions["sni_hostname"] == "rezept.example"


def test_weiterleitung_nach_innen_gesperrt(monkeypatch):
    _loest_auf(monkeypatch, ["93.184.215.14"], ["127.0.0.1"])
    monkeypatch.setattr(httpx.HTTPTransport, "handle_request", lambda self, r: httpx.Response(302, headers={"location": "http://intern.example/"}))
    with netz.kunde() as k, pytest.raises(netz.NichtOeffentlich):
        k.get("https://rezept.example/")


@pytest.mark.parametrize("weg,koerper", [("extract", {"text": "x"}), ("extract/text", {"text": "x"}), ("autotag", {"recipe_id": "x"})])
def test_alte_endpunkte_nur_angemeldet(weg, koerper):
    assert TestClient(app).post(f"/api/{weg}", json=koerper).status_code == 401


def test_bild_endpunkt_nur_angemeldet():
    assert TestClient(app).post("/api/extract/image", files={"file": ("a.png", b"x", "image/png")}).status_code == 401
