import json
from unittest.mock import patch

import pytest

from app.models import Ingredient, Recipe
from app.services.translator import detect_language, translate_recipe

OLLAMA_URL = "127.0.0.1:11433"
MODEL = "gemma4:26b"


# ---------------------------------------------------------------------------
# detect_language
# ---------------------------------------------------------------------------


def test_detect_language_german():
    text = "Rühre Mehl und Eier zusammen und backe den Kuchen im Ofen."
    lang = detect_language(text)
    assert lang == "de"


def test_detect_language_english():
    text = "Mix the flour and eggs together and bake the cake in the oven."
    lang = detect_language(text)
    assert lang == "en"


def test_detect_language_fallback():
    with patch("langdetect.detect", side_effect=Exception("fail")):
        lang = detect_language("xyz")
    assert lang == "unknown"


# ---------------------------------------------------------------------------
# translate_recipe — German input (no Ollama call expected)
# ---------------------------------------------------------------------------


def _make_german_recipe() -> Recipe:
    return Recipe(
        titel="Apfelkuchen",
        zutaten=[Ingredient(zutat="Mehl", rohtext="200g Mehl", menge="200", einheit="g")],
        schritte=["Mehl sieben.", "Eier hinzufügen.", "Backen."],
        tags=["Kuchen"],
        sprache_quelle=None,
    )


def test_translate_recipe_german_returned_unchanged():
    recipe = _make_german_recipe()
    with patch("app.services.translator.detect_language", return_value="de"):
        result = translate_recipe(recipe, OLLAMA_URL, MODEL)

    assert result.titel == "Apfelkuchen"
    assert result.sprache_quelle == "de"


def test_translate_recipe_german_no_ollama_call():
    recipe = _make_german_recipe()
    with patch("app.services.translator.detect_language", return_value="de"), \
         patch("app.services.translator.ollama_generate") as mock_gen:
        translate_recipe(recipe, OLLAMA_URL, MODEL)
        mock_gen.assert_not_called()


# ---------------------------------------------------------------------------
# translate_recipe — Non-German input (Ollama mock)
# ---------------------------------------------------------------------------


def _make_english_recipe() -> Recipe:
    return Recipe(
        titel="Apple Cake",
        zutaten=[Ingredient(zutat="flour", rohtext="200g flour", menge="200", einheit="g")],
        schritte=["Sift the flour.", "Add eggs.", "Bake."],
        tags=["Cake"],
        sprache_quelle=None,
    )


def test_translate_recipe_english_calls_ollama():
    recipe = _make_english_recipe()
    translated_payload = {
        "titel": "Apfelkuchen",
        "zutaten": [{"menge": "200", "einheit": "g", "zutat": "Mehl", "rohtext": "200g flour"}],
        "schritte": ["Mehl sieben.", "Eier hinzufügen.", "Backen."],
        "tags": ["Kuchen", "Backen"],
    }
    with patch("app.services.translator.detect_language", return_value="en"), \
         patch("app.services.translator.ollama_generate", return_value=json.dumps(translated_payload)) as mock_gen:
        result = translate_recipe(recipe, OLLAMA_URL, MODEL)

    mock_gen.assert_called_once()
    assert result.titel == "Apfelkuchen"
    assert result.sprache_quelle == "en"
    assert result.zutaten[0].zutat == "Mehl"
    assert result.zutaten[0].rohtext == "200g flour"
    assert "Kuchen" in result.tags


def test_translate_recipe_rohtext_preserved():
    recipe = _make_english_recipe()
    original_rohtext = "200g flour"
    translated_payload = {
        "titel": "Apfelkuchen",
        "zutaten": [{"menge": "200", "einheit": "g", "zutat": "Mehl", "rohtext": original_rohtext}],
        "schritte": ["Backen."],
        "tags": [],
    }
    with patch("app.services.translator.detect_language", return_value="en"), \
         patch("app.services.translator.ollama_generate", return_value=json.dumps(translated_payload)):
        result = translate_recipe(recipe, OLLAMA_URL, MODEL)

    assert result.zutaten[0].rohtext == original_rohtext


def test_translate_recipe_invalid_json_falls_back():
    recipe = _make_english_recipe()

    with patch("app.services.translator.detect_language", return_value="en"), \
         patch("app.services.translator.ollama_generate", return_value="Das ist kein JSON"):
        result = translate_recipe(recipe, OLLAMA_URL, MODEL)

    assert result.titel == "Apple Cake"
    assert result.sprache_quelle == "en"
