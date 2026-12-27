"""Tests für die Wahl der Schnittstelle und das Ausweichen auf Ollama."""

import json

import httpx
import pytest

from app.services import ollama_client

HAUPT = "http://haupt:8000/v1"


@pytest.fixture
def server(monkeypatch):
    """Fängt HTTP-Aufrufe ab; ``antworten`` legt je Host eine Funktion fest."""
    aufrufe, antworten = [], {}
    echt = httpx.Client

    def behandle(request):
        aufrufe.append((str(request.url), json.loads(request.content), request.headers.get("authorization")))
        return antworten[request.url.host](request)

    monkeypatch.setattr(
        ollama_client.httpx, "Client", lambda **kw: echt(transport=httpx.MockTransport(behandle), **kw)
    )
    monkeypatch.setattr(ollama_client.settings, "OLLAMA_URL", "http://ollama:11433")
    monkeypatch.setattr(ollama_client.settings, "OLLAMA_MODEL", "gemma4:26b")
    monkeypatch.setattr(ollama_client.settings, "OLLAMA_TOKEN", "geheim")
    antworten["ollama"] = lambda r: httpx.Response(200, json={"response": "von Ollama"})
    return aufrufe, antworten


def test_v1_url_nutzt_chat_completions(server):
    aufrufe, antworten = server
    antworten["haupt"] = lambda r: httpx.Response(200, json={"choices": [{"message": {"content": "von HAUPT"}}]})
    assert ollama_client.ollama_generate(HAUPT, "qwen3.8-flash-next", "Hallo", system="Sei kurz") == "von HAUPT"
    url, daten, _ = aufrufe[0]
    assert url == f"{HAUPT}/chat/completions"
    assert [m["role"] for m in daten["messages"]] == ["system", "user"]
    assert daten["chat_template_kwargs"] == {"enable_thinking": False}


def _zu_langsam(request):
    raise httpx.ReadTimeout("zu langsam", request=request)


@pytest.mark.parametrize("stoerung", [lambda r: httpx.Response(503), _zu_langsam])
def test_ausgelasteter_dienst_weicht_auf_ollama_aus(server, stoerung):
    aufrufe, antworten = server
    antworten["haupt"] = stoerung
    assert ollama_client.ollama_generate(HAUPT, "qwen3.8-flash-next", "Hallo") == "von Ollama"
    url, daten, auth = aufrufe[1]
    assert (url, daten["model"], auth) == ("http://ollama:11433/api/generate", "gemma4:26b", "Bearer geheim")


def test_bilder_gehen_an_ollama(server):
    aufrufe, _ = server
    assert ollama_client.ollama_generate("http://ollama:11433", "gemma4:26b", "Lies", images=["abc"]) == "von Ollama"
    assert aufrufe[0][1]["images"] == ["abc"]


def test_bilder_gehen_auch_an_v1(server):
    aufrufe, antworten = server
    antworten["haupt"] = lambda r: httpx.Response(200, json={"choices": [{"message": {"content": "gelesen"}}]})
    assert ollama_client.ollama_generate(HAUPT, "sieht", "Lies", images=["/9j/abc"]) == "gelesen"
    text, bild = aufrufe[0][1]["messages"][0]["content"]
    assert text == {"type": "text", "text": "Lies"}
    assert bild["image_url"]["url"] == "data:image/jpeg;base64,/9j/abc"


def test_dienst_ohne_unsere_zusaetze(server):
    """OpenAI und andere lehnen unbekannte Felder mit 400 ab: dann schlicht, und beim nächsten Mal gleich."""
    aufrufe, antworten = server
    antworten["haupt"] = lambda r: (
        httpx.Response(400) if b"chat_template_kwargs" in r.content
        else httpx.Response(200, json={"choices": [{"message": {"content": "<think>hm</think>\n{}"}}]})
    )
    for _ in range(2):
        assert ollama_client.ollama_generate(HAUPT, "m", "Hallo", system="Sei kurz", schema={"type": "object"}) == "{}"
    assert len(aufrufe) == 3
    schlicht = aufrufe[2][1]
    assert set(schlicht) == {"model", "messages"} and "Schema" in schlicht["messages"][0]["content"]


def test_ohne_ollama_kein_ausweichen(server, monkeypatch):
    monkeypatch.setattr(ollama_client.settings, "OLLAMA_URL", "")
    server[1]["haupt"] = lambda r: httpx.Response(503)
    with pytest.raises(httpx.HTTPStatusError):
        ollama_client.ollama_generate(HAUPT, "m", "Hallo")
    with pytest.raises(ollama_client.KeineKi):
        ollama_client.ollama_generate("", "", "Hallo")


@pytest.mark.parametrize("antwort", ['{"titel": "A\nB"}', '```json\n{"titel": "A\nB"}\n```', 'Gern:\n{"titel": "A\nB"}\nFertig.'])
def test_lies_json_mit_beiwerk(antwort):
    assert ollama_client.lies_json(antwort) == {"titel": "A\nB"}


@pytest.mark.parametrize("antwort", ["", "Kein Rezept", '{"titel": '])
def test_lies_json_ohne_objekt(antwort):
    with pytest.raises(ValueError):
        ollama_client.lies_json(antwort)


def test_ohne_adresse_gleich_ollama(server):
    aufrufe, _ = server
    assert ollama_client.ollama_generate("", "qwen3.8-flash-next", "Hallo") == "von Ollama"
    assert [(u, d["model"]) for u, d, _ in aufrufe] == [("http://ollama:11433/api/generate", "gemma4:26b")]
