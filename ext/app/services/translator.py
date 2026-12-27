import json
import logging
from pathlib import Path

from app.models import Ingredient, Recipe
from app.services.ollama_client import lies_json, ollama_generate

logger = logging.getLogger(__name__)

_PROMPT_PATH = Path(__file__).parent.parent / "prompts" / "translation.txt"
_TRANSLATION_PROMPT = _PROMPT_PATH.read_text(encoding="utf-8")


def detect_language(text: str) -> str:
    try:
        from langdetect import detect

        return detect(text)
    except Exception:
        return "unknown"


def translate_recipe(recipe: Recipe, ollama_url: str, model: str, token: str = "") -> Recipe:
    sample_text = recipe.titel + " " + " ".join(recipe.schritte[:3])
    lang = detect_language(sample_text)

    recipe = recipe.model_copy(update={"sprache_quelle": lang})

    if lang == "de":
        return recipe

    input_payload = {
        "titel": recipe.titel,
        "zutaten": [z.model_dump() for z in recipe.zutaten],
        "schritte": recipe.schritte,
        "tags": recipe.tags,
    }
    prompt = _TRANSLATION_PROMPT + json.dumps(input_payload, ensure_ascii=False)

    raw = ollama_generate(ollama_url, model, prompt, token=token, timeout=120.0)

    try:
        translated = lies_json(raw)
    except ValueError:
        logger.warning("Ollama lieferte kein gueltiges JSON — Original-Rezept wird verwendet")
        return recipe

    zutaten = [
        Ingredient(
            menge=z.get("menge"),
            einheit=z.get("einheit"),
            zutat=z.get("zutat", ""),
            rohtext=z.get("rohtext", ""),
        )
        for z in translated.get("zutaten", [])
    ]

    return recipe.model_copy(
        update={
            "titel": translated.get("titel", recipe.titel),
            "zutaten": zutaten,
            "schritte": translated.get("schritte", recipe.schritte),
            "tags": translated.get("tags", recipe.tags),
        }
    )
