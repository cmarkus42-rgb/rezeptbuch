"""Zerlegen für den Ablaufplan: prüfen, nachbessern lassen, nur einmal je Rezeptstand rechnen."""

import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app import anmeldung
from app.main import app
from app.routers import bausteine as router
from app.services import bausteine as dienst

REZEPT = {
    "titel": "Suppe", "portionen": 4,
    "zutaten": [{"menge": "1", "einheit": "kg", "zutat": "Möhren"}, {"menge": "1", "einheit": "l", "zutat": "Wasser"}],
    "schritte": ["Möhren schälen.", "Mit Wasser 20–25 Min. kochen."],
}


def _teil(id, zutaten, vor=(), text="", aktiv=5):
    return {"id": id, "titel": id, "text": text, "zutaten": [{"nr": n, "anteil": ""} for n in zutaten], "vorprodukte": list(vor), "ergebnis": id,
            "aktiv_min": aktiv, "warten_min": 0, "geraet": "keins", "temp_c": 0, "haltbar_std": 0, "aufwaermen_min": 0}


GUT = [_teil("b1", [1]), _teil("b2", [2], ["b1"], "20 bis 25 Minuten kochen.")]


def test_gute_zerlegung_hat_nichts_zu_beanstanden():
    assert dienst.pruefe(REZEPT, GUT) == ([], [])


@pytest.mark.parametrize("teile,fehler,maengel", [
    ([], 1, 0),
    ([_teil("b1", [1]), _teil("b2", [2], text="20 bis 25 Minuten")], 1, 0),  # Ergebnis von b1 bleibt liegen
    ([_teil("b1", [1], ["b2"]), _teil("b2", [2], ["b1"], "20 bis 25 Minuten")], 1, 0),  # Vorprodukt kommt später
    ([_teil("b1", [1, 9], text="20 bis 25 Minuten"), _teil("b2", [2], ["b1"])], 1, 0),  # Zutat 9 gibt es nicht
    ([_teil("b1", [1], aktiv=0), GUT[1]], 1, 0),
    ([_teil("b1", [1]), _teil("b2", [], ["b1"], "30 Minuten kochen.")], 0, 3),  # Wasser und Zeit fehlen, 30 erfunden
])
def test_pruefung_findet(teile, fehler, maengel):
    assert tuple(map(len, dienst.pruefe(REZEPT, teile))) == (fehler, maengel)


def _modell(monkeypatch, *antworten):
    prompts, rest = [], list(antworten)
    monkeypatch.setattr(dienst, "ollama_generate", lambda *a, **kw: prompts.append(a[2]) or (rest.pop(0) if len(rest) > 1 else rest[0]))
    return prompts


def _json(teile):
    return json.dumps({"bausteine": teile})


def test_maengel_gehen_ans_modell_zurueck(monkeypatch):
    prompts = _modell(monkeypatch, _json([GUT[0], _teil("b2", [], ["b1"], "20 bis 25 Minuten")]), _json(GUT))
    assert dienst.zerlege(REZEPT, "u", "m") == (GUT, [])
    assert len(prompts) == 2 and "2 (Wasser)" in prompts[1]


def test_kleine_maengel_werden_gemeldet_fehler_abgelehnt(monkeypatch):
    ohne_wasser = [GUT[0], _teil("b2", [], ["b1"], "20 bis 25 Minuten")]
    _modell(monkeypatch, "kaputt", _json(ohne_wasser))
    assert dienst.zerlege(REZEPT, "u", "m") == (ohne_wasser, ["Diese Zutaten fehlen: 2 (Wasser)"])
    prompts = _modell(monkeypatch, "kaputt")
    with pytest.raises(ValueError):
        dienst.zerlege(REZEPT, "u", "m")
    assert len(prompts) == dienst.VERSUCHE


def test_ueberfluessige_verbindung_faellt_weg(monkeypatch):
    drei = [_teil("b1", [1]), _teil("b2", [2], ["b1"], "20 bis 25 Minuten"), _teil("b3", [], ["b1", "b2"])]
    prompts = _modell(monkeypatch, _json(drei))
    teile, maengel = dienst.zerlege(REZEPT, "u", "m")
    assert [b["vorprodukte"] for b in teile] == [[], ["b1"], ["b2"]] and maengel == [] and len(prompts) == 1


def test_geteiltes_ergebnis_wird_notfalls_mit_hinweis_geplant(monkeypatch):
    vier = [_teil("b1", [1]), _teil("b2", [2], ["b1"], "20 bis 25 Minuten"), _teil("b3", [], ["b1"]), _teil("b4", [], ["b2", "b3"])]
    prompts = _modell(monkeypatch, _json(vier))
    teile, maengel = dienst.zerlege(REZEPT, "u", "m")
    assert [b["vorprodukte"] for b in teile] == [[], ["b1"], [], ["b2", "b3"]]
    assert maengel == ["„b1“ wird auch für „b3“ gebraucht."] and len(prompts) == dienst.VERSUCHE


def test_geteiltes_ergebnis_bleibt_wo_es_genannt_wird():
    vier = [_teil("b1", [1]), _teil("b2", [], ["b1"]), _teil("b3", [2], ["b1"], "Geröstetes Gemüse zugeben."), _teil("b4", [], ["b2", "b3"])]
    vier[0]["ergebnis"] = "geröstetes Gemüse"
    assert [b["vorprodukte"] for b in dienst._notbehelf(vier)[0]] == [[], [], ["b1"], ["b2", "b3"]]


def test_stand_haengt_nur_am_inhalt():
    assert dienst.stand(REZEPT) == dienst.stand({**REZEPT, "titel": "Andere", "tags": ["x"]})
    assert dienst.stand(REZEPT) != dienst.stand({**REZEPT, "portionen": 6})


@pytest.fixture
def pocketbase(monkeypatch):
    """Kleiner Ersatz für PocketBase; merkt sich gespeicherte Bausteine."""
    ablage: list[dict] = []
    echt = httpx.AsyncClient

    def antworte(r: httpx.Request) -> httpx.Response:
        if r.url.path.endswith("auth-refresh"):
            return httpx.Response(200 if r.headers["Authorization"] == "gut" else 401, json={})
        if "/recipes/" in r.url.path:
            return httpx.Response(200, json=REZEPT) if r.url.path.endswith("a" * 15) else httpx.Response(404)
        if r.method == "GET":
            return httpx.Response(200, json={"items": ablage})
        daten = json.loads(r.content)
        ablage[:] = [{"id": "x", **daten}]
        return httpx.Response(200, json=ablage[0])

    kunde = lambda **kw: echt(**{**kw, "transport": httpx.MockTransport(antworte)})
    monkeypatch.setattr(router.httpx, "AsyncClient", kunde)
    monkeypatch.setattr(anmeldung.httpx, "AsyncClient", kunde)
    return ablage


def test_einmal_rechnen_dann_gemerkt(monkeypatch, pocketbase):
    prompts = _modell(monkeypatch, _json(GUT))
    client, kopf = TestClient(app), {"Authorization": "gut"}
    for _ in range(2):
        antwort = client.post("/api/bausteine", json={"rezept": "a" * 15}, headers=kopf)
        assert antwort.status_code == 200 and antwort.json() == {"teile": GUT, "maengel": []}
    assert len(prompts) == 1
    pocketbase[0]["stand"] = "veraltet"
    client.post("/api/bausteine", json={"rezept": "a" * 15}, headers=kopf)
    assert len(prompts) == 2


def test_zugang_und_unbekanntes(monkeypatch, pocketbase):
    prompts = _modell(monkeypatch, _json(GUT))
    client = TestClient(app)
    assert client.post("/api/bausteine", json={"rezept": "a" * 15}).status_code == 401
    assert client.post("/api/bausteine", json={"rezept": "b" * 15}, headers={"Authorization": "gut"}).status_code == 404
    assert client.post("/api/bausteine", json={"rezept": '" || 1=1'}, headers={"Authorization": "gut"}).status_code == 422
    assert prompts == []
