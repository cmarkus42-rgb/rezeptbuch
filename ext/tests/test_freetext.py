import json
from unittest.mock import patch

import pytest

from app.models import Recipe
from app.services.freetext import extract_from_text

OLLAMA_URL = "http://127.0.0.1:11433"
MODEL = "gemma4:26b"

RECIPE_PAYLOAD = {
    "titel": "Kartoffelsuppe",
    "zutaten": [
        {"menge": "500", "einheit": "g", "zutat": "Kartoffeln", "rohtext": "500g potatoes"},
        {"menge": "1", "einheit": "l", "zutat": "Gemüsebrühe", "rohtext": "1l vegetable broth"},
    ],
    "schritte": ["Kartoffeln schälen.", "Brühe aufkochen.", "Kartoffeln weich kochen."],
    "tags": ["Hauptgericht", "Suppe"],
    "kalorien": 320,
    "sprache_quelle": "en",
}

SAMPLE_TEXT = """
Potato Soup Recipe

Ingredients:
- 500g potatoes
- 1l vegetable broth

Steps:
1. Peel potatoes.
2. Bring broth to a boil.
3. Cook potatoes until tender.
"""


# ---------------------------------------------------------------------------
# extract_from_text — success path
# ---------------------------------------------------------------------------


def test_extract_from_text_returns_recipe():
    with patch("app.services.freetext.ollama_generate", return_value=json.dumps(RECIPE_PAYLOAD)):
        result = extract_from_text(SAMPLE_TEXT, OLLAMA_URL, MODEL)

    assert isinstance(result, Recipe)
    assert result.titel == "Kartoffelsuppe"
    assert result.quell_typ == "paste"
    assert result.quell_url is None


def test_extract_from_text_maps_zutaten():
    with patch("app.services.freetext.ollama_generate", return_value=json.dumps(RECIPE_PAYLOAD)):
        result = extract_from_text(SAMPLE_TEXT, OLLAMA_URL, MODEL)

    assert len(result.zutaten) == 2
    assert result.zutaten[0].zutat == "Kartoffeln"
    assert result.zutaten[0].menge == "500"
    assert result.zutaten[0].einheit == "g"
    assert result.zutaten[0].rohtext == "500g potatoes"


def test_extract_from_text_maps_metadata():
    with patch("app.services.freetext.ollama_generate", return_value=json.dumps(RECIPE_PAYLOAD)):
        result = extract_from_text(SAMPLE_TEXT, OLLAMA_URL, MODEL)

    assert result.kalorien == 320
    assert result.sprache_quelle == "en"
    assert "Suppe" in result.tags


# ---------------------------------------------------------------------------
# extract_from_text — JSON embedded in prose (regex fallback)
# ---------------------------------------------------------------------------


def test_extract_from_text_json_regex_fallback():
    prose_response = "Here is the extracted recipe: " + json.dumps(RECIPE_PAYLOAD) + " Done."

    with patch("app.services.freetext.ollama_generate", return_value=prose_response):
        result = extract_from_text(SAMPLE_TEXT, OLLAMA_URL, MODEL)

    assert result.titel == "Kartoffelsuppe"


# ---------------------------------------------------------------------------
# extract_from_text — no recipe raises ValueError
# ---------------------------------------------------------------------------


def test_extract_from_text_no_json_raises():
    with patch("app.services.freetext.ollama_generate", return_value="Das ist kein Rezept."):
        with pytest.raises(ValueError, match="Kein Rezept im Text erkannt"):
            extract_from_text("Das ist kein Rezept.", OLLAMA_URL, MODEL)


def test_extract_from_text_missing_titel_raises():
    payload_no_titel = {**RECIPE_PAYLOAD, "titel": ""}

    with patch("app.services.freetext.ollama_generate", return_value=json.dumps(payload_no_titel)):
        with pytest.raises(ValueError, match="Kein Rezept im Text erkannt"):
            extract_from_text("some text", OLLAMA_URL, MODEL)


def test_extract_from_text_does_not_fetch_url():
    """Ensure no HTTP GET is made — text is sent directly to Ollama."""
    with patch("app.services.freetext.ollama_generate", return_value=json.dumps(RECIPE_PAYLOAD)) as mock_gen:
        extract_from_text(SAMPLE_TEXT, OLLAMA_URL, MODEL)
        mock_gen.assert_called_once()


def test_bitte_ums_umrechnen_steht_nur_im_gesprochenen_auftrag(monkeypatch):
    gesehen = []
    monkeypatch.setattr("app.services.freetext.ollama_generate", lambda *a, **k: gesehen.append(k["system"]) or '{"titel": "Streusel"}')
    for gesprochen in (True, False):
        extract_from_text("drei zwei eins", "u", "m", "", gesprochen)
    assert "100 g per part" in gesehen[0] and "100 g per part" not in gesehen[1]
