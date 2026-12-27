import base64
import json
from unittest.mock import patch

import pytest

from app.models import Recipe
from app.services.screenshot import extract_from_image

OLLAMA_URL = "http://127.0.0.1:11433"
MODEL = "gemma4:26b"

RECIPE_PAYLOAD = {
    "titel": "Avocado Toast",
    "zutaten": [
        {"menge": "2", "einheit": "Scheiben", "zutat": "Brot", "rohtext": "2 slices bread"},
        {"menge": "1", "einheit": "Stk", "zutat": "Avocado", "rohtext": "1 avocado"},
    ],
    "schritte": ["Brot toasten.", "Avocado zerdrücken.", "Auftragen."],
    "tags": ["Frühstück", "Vegan"],
    "kalorien": 320,
    "sprache_quelle": "en",
}

FAKE_IMAGE = b"\x89PNG\r\n\x1a\n" + b"\x00" * 100  # minimal fake PNG bytes


# ---------------------------------------------------------------------------
# extract_from_image — success path
# ---------------------------------------------------------------------------


def test_extract_from_image_returns_recipe():
    with patch("app.services.screenshot.ollama_generate", return_value=json.dumps(RECIPE_PAYLOAD)):
        result = extract_from_image(FAKE_IMAGE, OLLAMA_URL, MODEL)

    assert isinstance(result, Recipe)
    assert result.titel == "Avocado Toast"
    assert result.quell_typ == "screenshot"
    assert result.quell_url is None


def test_extract_from_image_maps_zutaten():
    with patch("app.services.screenshot.ollama_generate", return_value=json.dumps(RECIPE_PAYLOAD)):
        result = extract_from_image(FAKE_IMAGE, OLLAMA_URL, MODEL)

    assert len(result.zutaten) == 2
    assert result.zutaten[0].zutat == "Brot"
    assert result.zutaten[1].zutat == "Avocado"


def test_extract_from_image_sends_base64():
    """Image bytes must be sent as base64 in the images field."""
    captured: dict = {}

    def fake_generate(ollama_url, model, prompt, images=None, **kwargs):
        captured["images"] = images or []
        return json.dumps(RECIPE_PAYLOAD)

    with patch("app.services.screenshot.ollama_generate", side_effect=fake_generate):
        extract_from_image(FAKE_IMAGE, OLLAMA_URL, MODEL)

    assert len(captured["images"]) == 1
    assert captured["images"][0] == base64.b64encode(FAKE_IMAGE).decode("ascii")


def test_extract_from_image_metadata():
    with patch("app.services.screenshot.ollama_generate", return_value=json.dumps(RECIPE_PAYLOAD)):
        result = extract_from_image(FAKE_IMAGE, OLLAMA_URL, MODEL)

    assert result.kalorien == 320
    assert result.sprache_quelle == "en"
    assert "Frühstück" in result.tags


# ---------------------------------------------------------------------------
# extract_from_image — error paths
# ---------------------------------------------------------------------------


def test_extract_from_image_raises_on_no_json():
    with patch("app.services.screenshot.ollama_generate", return_value="Kein Rezept erkennbar."):
        with pytest.raises(ValueError, match="Kein Rezept im Bild erkannt"):
            extract_from_image(FAKE_IMAGE, OLLAMA_URL, MODEL)


def test_extract_from_image_raises_on_empty_title():
    payload_no_title = {**RECIPE_PAYLOAD, "titel": ""}

    with patch("app.services.screenshot.ollama_generate", return_value=json.dumps(payload_no_title)):
        with pytest.raises(ValueError, match="Kein Rezept im Bild erkannt"):
            extract_from_image(FAKE_IMAGE, OLLAMA_URL, MODEL)


def test_extract_from_image_raises_on_http_error():
    import httpx

    with patch("app.services.screenshot.ollama_generate", side_effect=httpx.HTTPStatusError(
        "500", request=httpx.Request("POST", "http://x"), response=httpx.Response(500)
    )):
        with pytest.raises(httpx.HTTPStatusError):
            extract_from_image(FAKE_IMAGE, OLLAMA_URL, MODEL)
