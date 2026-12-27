"""Tests for metric conversion of recipe ingredients."""
import pytest
from app.models import Ingredient
from app.services.converter import convert_to_metric


def _ing(menge, einheit, zutat, rohtext=None):
    return Ingredient(
        menge=menge,
        einheit=einheit,
        zutat=zutat,
        rohtext=rohtext or f"{menge} {einheit} {zutat}".strip(),
    )


def test_cup_flour():
    result = convert_to_metric([_ing("1", "cup", "flour")])[0]
    assert result.menge == "125"
    assert result.einheit == "g"


def test_cup_flour_plural():
    result = convert_to_metric([_ing("2", "cups", "flour")])[0]
    assert result.menge == "250"
    assert result.einheit == "g"


def test_lbs_chicken():
    result = convert_to_metric([_ing("2", "lbs", "chicken")])[0]
    # 2 * 453.592 = 907.184 → rounds to 907.2 → but let's check value
    assert float(result.menge) == pytest.approx(907.2, abs=0.5)
    assert result.einheit == "g"


def test_loeffel_bleiben_loeffel():
    """1 tbsp ist 1 EL, nicht 14,8 ml."""
    for einheit, deutsch in (("tbsp", "EL"), ("Tablespoons", "EL"), ("tsp", "TL")):
        result = convert_to_metric([_ing("1 1/2", einheit, "olive oil")])[0]
        assert (result.menge, result.einheit) == ("1 1/2", deutsch)


@pytest.mark.parametrize("menge,einheit,zutat,soll", [
    ("1/2", "cup", "flour", ("62.5", "g")),
    ("1 1/2", "cups", "milk", ("360", "ml")),
    ("1½", "cups", "milk", ("360", "ml")),
    ("2-3", "cups", "milk", ("480-720", "ml")),
    ("etwas", "cup", "milk", ("etwas", "cup")),
    ("¼", "l", "Milch", ("0.25", "l")),
    ("1500", "g", "Mehl", ("1.5", "kg")),
])
def test_brueche_und_bereiche(menge, einheit, zutat, soll):
    result = convert_to_metric([_ing(menge, einheit, zutat)])[0]
    assert (result.menge, result.einheit) == soll


def test_already_metric_grams():
    rohtext = "500g Mehl"
    ing = Ingredient(menge="500", einheit="g", zutat="Mehl", rohtext=rohtext)
    result = convert_to_metric([ing])[0]
    assert result.menge == "500"
    assert result.einheit == "g"
    assert result.rohtext == rohtext  # rohtext untouched


def test_no_quantity_unchanged():
    """Freitext-Zutat ohne Menge bleibt unveraendert."""
    ing = Ingredient(menge=None, einheit=None, zutat="Salz", rohtext="Salz nach Geschmack")
    result = convert_to_metric([ing])[0]
    assert result.menge is None
    assert result.einheit is None
    assert result.rohtext == "Salz nach Geschmack"


def test_oz_to_grams():
    result = convert_to_metric([_ing("4", "oz", "cheese")])[0]
    assert float(result.menge) == pytest.approx(113.4, abs=0.5)
    assert result.einheit == "g"


def test_large_ml_promotes_to_l():
    """1000 ml or more should be expressed in litres."""
    result = convert_to_metric([_ing("4", "cups", "water")])[0]
    # 4 * 240 = 960 ml → stays ml; use 5 cups = 1200 ml → l
    result5 = convert_to_metric([_ing("5", "cups", "water")])[0]
    assert result5.einheit == "l"
    assert float(result5.menge) == pytest.approx(1.2, abs=0.01)


def test_large_grams_promotes_to_kg():
    result = convert_to_metric([_ing("3", "lbs", "potatoes")])[0]
    # 3 * 453.592 = 1360.776 g → 1.4 kg
    assert result.einheit == "kg"
    assert float(result.menge) == pytest.approx(1.4, abs=0.05)


def test_cup_sugar():
    result = convert_to_metric([_ing("1", "cup", "sugar")])[0]
    assert result.menge == "200"
    assert result.einheit == "g"


def test_cup_butter():
    result = convert_to_metric([_ing("1", "cup", "butter")])[0]
    assert result.menge == "227"
    assert result.einheit == "g"


def test_rohtext_never_modified():
    rohtext_original = "2 cups flour — sifted"
    ing = Ingredient(menge="2", einheit="cups", zutat="flour", rohtext=rohtext_original)
    result = convert_to_metric([ing])[0]
    assert result.rohtext == rohtext_original


def test_unknown_unit_unchanged():
    ing = _ing("1", "bunch", "parsley")
    result = convert_to_metric([ing])[0]
    assert result.einheit == "bunch"
    assert result.menge == "1"


@pytest.mark.parametrize("menge,einheit,zutat,soll", [
    ("5", "Zehen", "Knoblauchzehen", ("5", None, "Knoblauchzehen")),
    ("4", "cloves", "Knoblauchzehe, gehackt", ("4", None, "Knoblauchzehe, gehackt")),
    ("4", "slices", "Scheiben Weißbrot", ("4", "Scheiben", "Weißbrot")),
    ("3", "cloves", "Knoblauch", ("3", "Zehen", "Knoblauch")),
    ("1", "Dose", "Tomaten", ("1", "Dose", "Tomaten")),
])
def test_zaehlmasse_deutsch_und_nicht_doppelt(menge, einheit, zutat, soll):
    result = convert_to_metric([_ing(menge, einheit, zutat)])[0]
    assert (result.menge, result.einheit, result.zutat) == soll
