import json
import re
from pathlib import Path

from bs4 import BeautifulSoup

from app.models import Ingredient, Recipe
from app.services import netz
from app.services.ollama_client import lies_json, ollama_generate

_PROMPT_PATH = Path(__file__).parent.parent / "prompts" / "extraction.txt"
_TAGGING_PROMPT_PATH = Path(__file__).parent.parent / "prompts" / "tagging.txt"


def clean_html(html: str) -> str:
    soup = BeautifulSoup(html, "html.parser")
    for tag in soup.find_all(["script", "style", "nav", "header", "footer"]):
        tag.decompose()
    return soup.get_text(separator="\n", strip=True)


def extract_with_llm(url: str, ollama_url: str, model: str, token: str = "") -> Recipe:
    with netz.kunde(10) as client:
        response = client.get(url)
        response.raise_for_status()

    text = clean_html(response.text)
    system_prompt = _PROMPT_PATH.read_text(encoding="utf-8")

    raw = ollama_generate(ollama_url, model, text, system=system_prompt, token=token, timeout=120.0)

    data = lies_json(raw)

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
        quell_url=url,
        quell_typ="url",
    )


_TAGS = {"type": "object", "properties": {"tags": {"type": "array", "items": {"type": "string"}, "maxItems": 14}}, "required": ["tags"]}


def _worte(antwort) -> list[str]:
    """Alle Tags der Antwort, auch wenn das Modell sie nach Rubriken gruppiert."""
    if isinstance(antwort, str):
        return [antwort]
    teile = antwort.values() if isinstance(antwort, dict) else antwort if isinstance(antwort, list) else []
    return [w for teil in teile for w in _worte(teil)]


def tag_recipe(
    recipe: "Recipe",
    source_tags: list[str],
    ollama_url: str,
    model: str,
    token: str = "",
) -> list[str]:
    """Use LLM to classify a recipe into canonical tags.

    Receives recipe data + original source tags as context hints.
    Returns a list of canonical tag strings.
    """
    system_prompt = _TAGGING_PROMPT_PATH.read_text(encoding="utf-8")

    zutaten_text = ", ".join(z.rohtext or z.zutat for z in recipe.zutaten)
    schritte_text = "\n".join(f"- {s}" for s in recipe.schritte[:10])
    source_hint = f"\nQuell-Tags von der Website: {', '.join(source_tags)}" if source_tags else ""

    user_prompt = (
        f"Titel: {recipe.titel}\n"
        f"Zutaten: {zutaten_text}\n"
        f"Schritte:\n{schritte_text}"
        f"{source_hint}"
    )

    raw = ollama_generate(ollama_url, model, user_prompt, system=system_prompt, token=token, timeout=60.0, schema=_TAGS)

    try:
        return _worte(json.loads(raw))
    except json.JSONDecodeError:
        match = re.search(r"\[.*\]", raw, re.DOTALL)
        return _worte(json.loads(match.group())) if match else []
