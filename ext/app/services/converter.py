"""Metric conversion for recipe ingredients."""
from __future__ import annotations

import re
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    pass

from app.models import Ingredient

# ---------------------------------------------------------------------------
# Density map: ingredient keyword → grams per cup
# Keys are lowercase substrings matched against the zutat field.
# ---------------------------------------------------------------------------
DENSITY_MAP: dict[str, float] = {
    "flour": 125.0,
    "mehl": 125.0,
    "sugar": 200.0,
    "zucker": 200.0,
    "brown sugar": 220.0,
    "brauner zucker": 220.0,
    "butter": 227.0,
    "milk": 240.0,
    "milch": 240.0,
    "cream": 240.0,
    "sahne": 240.0,
    "water": 240.0,
    "wasser": 240.0,
    "rice": 185.0,
    "reis": 185.0,
    "oats": 90.0,
    "haferflocken": 90.0,
    "honey": 340.0,
    "honig": 340.0,
    "oil": 220.0,
    "oel": 220.0,
    "öl": 220.0,
    "cocoa": 100.0,
    "kakao": 100.0,
    "breadcrumbs": 115.0,
    "semmelbrösel": 115.0,
    "semmelbroesel": 115.0,
    "almonds": 143.0,
    "mandeln": 143.0,
    "walnuts": 100.0,
    "walnüsse": 100.0,
    "walnuesse": 100.0,
    "chocolate chips": 170.0,
    "schokoladentropfen": 170.0,
    "cornmeal": 138.0,
    "maismehl": 138.0,
    "powdered sugar": 120.0,
    "puderzucker": 120.0,
    "sour cream": 230.0,
    "sauerrahm": 230.0,
    "yogurt": 245.0,
    "joghurt": 245.0,
    "peanut butter": 258.0,
    "erdnussbutter": 258.0,
}

# Default density for unknown ingredients: water (240 ml/cup → treat as ml)
_DEFAULT_CUP_ML = 240.0

# ---------------------------------------------------------------------------
# Fixed conversion factors to SI units
# Liquids → ml/l, solids → g/kg
# ---------------------------------------------------------------------------
_UNIT_CONVERSIONS: dict[str, tuple[float, str]] = {
    # volume → ml
    "fl oz": (29.574, "ml"),
    "fluid ounce": (29.574, "ml"),
    "fluid ounces": (29.574, "ml"),
    "pint": (473.176, "ml"),
    "pints": (473.176, "ml"),
    "quart": (946.353, "ml"),
    "quarts": (946.353, "ml"),
    "gallon": (3785.41, "ml"),
    "gallons": (3785.41, "ml"),
    # weight → g
    "oz": (28.3495, "g"),
    "ounce": (28.3495, "g"),
    "ounces": (28.3495, "g"),
    "lb": (453.592, "g"),
    "lbs": (453.592, "g"),
    "pound": (453.592, "g"),
    "pounds": (453.592, "g"),
}

# Löffel bleiben Löffel: 1 tbsp ist 1 EL, nicht 14,8 ml. Zählmaße nur übersetzen.
_DEUTSCH = {
    **dict.fromkeys(("tsp", "tsps", "teaspoon", "teaspoons"), "TL"),
    **dict.fromkeys(("tbsp", "tbsps", "tablespoon", "tablespoons"), "EL"),
    **dict.fromkeys(("clove", "cloves"), "Zehen"), **dict.fromkeys(("slice", "slices"), "Scheiben"),
    **dict.fromkeys(("can", "cans"), "Dose"), "pinch": "Prise",
}

# Already-metric units — leave untouched
_METRIC_UNITS = {"g", "kg", "ml", "l", "mg"}


_BRUCH = {"½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 0.125}


def _zahl(text: str) -> float:
    """„1 1/2“, „1½“, „3/4“ und „1,5“ als Zahl; ValueError bei allem anderen."""
    summe = 0.0
    teile = re.sub(r"([½¼¾⅓⅔⅛])", r" \1 ", text).split()
    if not teile:
        raise ValueError(text)
    for teil in teile:
        if teil in _BRUCH:
            summe += _BRUCH[teil]
        elif re.fullmatch(r"\d+/[1-9]\d*", teil):
            zaehler, nenner = teil.split("/")
            summe += int(zaehler) / int(nenner)
        else:
            summe += float(teil.replace(",", "."))
    return summe


def _normalise_unit(raw: str) -> str:
    """Lower-case and strip the unit string for lookup."""
    return raw.strip().lower()


def _cups_to_metric(amount: float, zutat: str) -> tuple[float, str]:
    """Convert `amount` cups to grams or ml based on ingredient density."""
    zutat_lower = zutat.lower()
    # Longest-match wins: try multi-word keys first
    matched_density: float | None = None
    matched_len = 0
    for keyword, density in DENSITY_MAP.items():
        if keyword in zutat_lower and len(keyword) > matched_len:
            matched_density = density
            matched_len = len(keyword)

    if matched_density is not None:
        # Decide unit: if density == 240 it's a liquid-like ingredient
        converted = amount * matched_density
        if matched_density == 240.0:
            return converted, "ml"
        # Arbitrary threshold: densities close to water → ml, others → g
        return converted, "g"

    # Unknown ingredient: treat as water (volume)
    return amount * _DEFAULT_CUP_ML, "ml"


def _round_nicely(value: float) -> str:
    """Return a clean numeric string (no trailing zeros)."""
    # ¼ l darf nicht zu 0,2 l werden
    return f"{round(value, 2 if value < 10 else 1):g}" if value < 1000 else str(round(value))


def _collapse_large(value: float, unit: str) -> tuple[float, str]:
    """Promote ml→l or g→kg when the value is large enough."""
    if unit == "ml" and value >= 1000:
        return value / 1000, "l"
    if unit == "g" and value >= 1000:
        return value / 1000, "kg"
    return value, unit


def _convert_ingredient(ing: Ingredient) -> Ingredient:
    """Return a (possibly new) Ingredient with metric menge/einheit."""
    if ing.menge is None or ing.einheit is None:
        # No quantity/unit — nothing to convert (e.g. "Salz nach Geschmack")
        return ing

    unit_norm = _normalise_unit(ing.einheit)
    if unit_norm in _DEUTSCH:
        return ing.model_copy(update={"einheit": _DEUTSCH[unit_norm]})

    # Bereich („2-3 cups“): beide Enden umrechnen
    enden = re.split(r"\s*(?:-|–|bis|to)\s*", ing.menge.strip())
    if len(enden) == 2 and all(enden) and unit_norm in {"cup", "cups", *_UNIT_CONVERSIONS}:
        von, bis = (_convert_ingredient(ing.model_copy(update={"menge": e})) for e in enden)
        return von.model_copy(update={"menge": f"{von.menge}-{bis.menge}"}) if von.einheit == bis.einheit else ing

    # Already metric — normalise representation only
    if unit_norm in _METRIC_UNITS:
        try:
            value = _zahl(ing.menge)
        except ValueError:
            return ing
        value, unit_out = _collapse_large(value, unit_norm)
        return ing.model_copy(update={"menge": _round_nicely(value), "einheit": unit_out})

    # Cup — ingredient-specific
    if unit_norm in ("cup", "cups"):
        try:
            value = _zahl(ing.menge)
        except ValueError:
            return ing
        converted, unit_out = _cups_to_metric(value, ing.zutat)
        converted, unit_out = _collapse_large(converted, unit_out)
        return ing.model_copy(update={"menge": _round_nicely(converted), "einheit": unit_out})

    # Fixed-factor units
    if unit_norm in _UNIT_CONVERSIONS:
        factor, unit_out = _UNIT_CONVERSIONS[unit_norm]
        try:
            value = _zahl(ing.menge)
        except ValueError:
            return ing
        converted = value * factor
        converted, unit_out = _collapse_large(converted, unit_out)
        return ing.model_copy(update={"menge": _round_nicely(converted), "einheit": unit_out})

    # Unknown unit — return unchanged
    return ing


def convert_to_metric(ingredients: list[Ingredient]) -> list[Ingredient]:
    """Convert all ingredients to metric units where possible.

    - Already-metric units (g, kg, ml, l) are left unchanged (values normalised).
    - Ingredients without menge/einheit are returned as-is.
    - rohtext is never modified.
    """
    return [_ohne_doppelte_einheit(_convert_ingredient(ing)) for ing in ingredients]


def _ohne_doppelte_einheit(ing: Ingredient) -> Ingredient:
    """„5 Zehen Knoblauchzehen“ → „5 Knoblauchzehen“, „4 Scheiben Scheiben Brot“ → „4 Scheiben Brot“."""
    einheit = (ing.einheit or "").strip().lower()
    if len(einheit) < 4:
        return ing
    erstes, _, rest = ing.zutat.partition(" ")
    if erstes.lower() == einheit and rest:
        return ing.model_copy(update={"zutat": rest})
    if erstes.lower().rstrip(",").endswith((einheit, einheit.removesuffix("n"))):
        return ing.model_copy(update={"einheit": None})
    return ing
