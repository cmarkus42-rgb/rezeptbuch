import base64
from pathlib import Path

from app.models import Ingredient, Recipe
from app.services.ollama_client import lies_json, ollama_generate

_PROMPT_PATH = Path(__file__).parent.parent / "prompts" / "extraction.txt"


def extract_from_image(image_data: bytes, ollama_url: str, model: str, token: str = "") -> Recipe:
    """Extract a recipe from an image (screenshot) via Ollama multimodal inference.

    Sends the image as base64 to Ollama's /api/generate endpoint using the
    ``images`` field (Gemma 4 / LLaVA-compatible).

    Raises:
        ValueError: If no recipe can be recognised in the image or the LLM
                    returns no parseable JSON.
    """
    system_prompt = _PROMPT_PATH.read_text(encoding="utf-8")
    image_b64 = base64.b64encode(image_data).decode("ascii")

    raw = ollama_generate(
        ollama_url,
        model,
        "Extrahiere das Rezept aus diesem Bild.",
        system=system_prompt,
        token=token,
        timeout=180.0,
        images=[image_b64],
    )

    try:
        data = lies_json(raw)
    except ValueError as exc:
        raise ValueError("Kein Rezept im Bild erkannt") from exc

    # Sanity check: LLM sometimes returns {"error": "..."} or an empty title
    if not data.get("titel"):
        raise ValueError("Kein Rezept im Bild erkannt")

    zutaten = [
        Ingredient(
            menge=z.get("menge"),
            einheit=z.get("einheit"),
            zutat=z["zutat"],
            rohtext=z.get("rohtext", z["zutat"]),
        )
        for z in data.get("zutaten", [])
    ]

    return Recipe(
        titel=data["titel"],
        zutaten=zutaten,
        schritte=data.get("schritte", []),
        tags=data.get("tags", []),
        portionen=data.get("portionen"),
        kalorien=data.get("kalorien"),
        sprache_quelle=data.get("sprache_quelle"),
        quell_url=None,
        quell_typ="screenshot",
    )
