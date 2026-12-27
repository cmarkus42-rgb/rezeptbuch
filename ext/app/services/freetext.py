from pathlib import Path

from app.models import Ingredient, Recipe
from app.services.ollama_client import lies_json, ollama_generate

_PROMPT_PATH = Path(__file__).parent.parent / "prompts" / "extraction.txt"


_GESPROCHEN = """

The text was spoken freely in a kitchen and transcribed automatically:
- Ignore filler words, small talk and thinking aloud.
- Corrections win: "drei Eier, nein, doch vier" means 4 Eier.
- Put things in cooking order: ingredients mentioned only while describing the steps belong in zutaten too, and an afterthought goes into the step where it is needed.
- Write amounts as digits ("zweihundert Gramm" → "200" and "g", "anderthalb" → "1.5", "ein halber" → "0.5").
- Misheard words: replace a word only if it makes no sense in a recipe and a similar sounding food or kitchen term does.
- schritte: short, complete sentences in the German infinitive ("Zwiebeln fein hacken."), one task per step. Keep every amount, time, temperature and tip.
- Never invent amounts, times or ingredients. What was not said stays null.
- Exception, requests to you: if the speaker asks for something to be worked out ("rechne das in Gramm um", "mach daraus Grammzahlen", "für acht Personen"), do it and leave the request itself out of the recipe.
  Ratios ("3-2-1", "drei Teile Mehl, zwei Teile Butter, ein Teil Zucker") are by weight. Asked for grams, multiply every part by the same number of grams. Use the total or the one amount that was said; if none was said, take 100 g per part ("3 Teile Mehl" → "300" "g").
  Then menge and einheit hold the grams, never "Teile", and the first step mentions the ratio inside its sentence ("Mehl, Butter und Zucker (3:2:1) verkneten.").
- If no name was given, use a plain descriptive titel."""


def extract_from_text(text: str, ollama_url: str, model: str, token: str = "", gesprochen: bool = False) -> Recipe:
    system_prompt = _PROMPT_PATH.read_text(encoding="utf-8") + (_GESPROCHEN if gesprochen else "")

    raw = ollama_generate(ollama_url, model, text, system=system_prompt, token=token, timeout=120.0)

    try:
        data = lies_json(raw)
    except ValueError as exc:
        raise ValueError("Kein Rezept im Text erkannt") from exc

    if not data.get("titel"):
        raise ValueError("Kein Rezept im Text erkannt")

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
        quell_typ="paste",
    )
