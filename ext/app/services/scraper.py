import re

import httpx
from recipe_scrapers import scrape_html

from app.models import Ingredient, Recipe
from app.services import netz


def validate_url(url: str) -> tuple[bool, str | None]:
    """HEAD/GET check with 10s timeout. Returns (valid, error_type)."""
    try:
        with netz.kunde(10) as client:
            resp = client.head(url)
            if resp.status_code >= 400:  # viele Seiten lehnen HEAD ab
                resp = client.get(url)
            if resp.status_code >= 400:
                return False, "http_error"
        return True, None
    except httpx.TimeoutException:
        return False, "timeout"
    except httpx.InvalidURL:
        return False, "invalid_url"
    except Exception:
        return False, "network_error"


_EINHEITEN = (
    "g|kg|mg|ml|cl|dl|l|gr|gramm|gram|grams|liter|litre|litres|el|tl|esslöffel|teelöffel|tbsp|tbsps|tablespoons?|tsp|tsps|teaspoons?|cups?|"
    "oz|ounces?|lbs?|pounds?|fl oz|fluid ounces?|pints?|quarts?|gallons?|prisen?|pinch|stück|stk|stangen?|stängel|zweige?|bund|dosen?|cans?|"
    "zehen?|cloves?|pkg|pck|pk|päckchen|packung|pkt|becher|tassen?|gläser|glas|scheiben?|slices?|handvoll|msp|messerspitzen?|würfel|blatt|blätter|tropfen|spritzer"
)
_ZAHL = r"(?:\d+\s+\d+/\d+|\d+/\d+|\d+(?:[.,]\d+)?\s?[½¼¾⅓⅔⅛]|\d+(?:[.,]\d+)?|[½¼¾⅓⅔⅛])"
_ZEILE = re.compile(rf"(?P<menge>{_ZAHL}(?:\s*(?:-|–|bis|to)\s*{_ZAHL})?)\s*(?:(?P<einheit>{_EINHEITEN})\b\.?\s+)?(?P<zutat>\S.*)", re.I | re.S)


def erste_zahl(wert: object) -> int | None:
    """Erste ganze Zahl: „4-6 Portionen“ → 4, „350,5 kcal“ → 350, „1.200 kcal“ → 1200."""
    treffer = re.search(r"\d+(?:[.,]\d{3}(?!\d))*", str(wert or ""))
    return int(re.sub(r"[.,]", "", treffer.group())) or None if treffer else None


def zutat_aus_zeile(text: str) -> Ingredient:
    """Zerlegt „1 1/2 cups flour“ in Menge, Einheit und Zutat; ohne Menge bleibt die Zeile die Zutat."""
    text = text.strip()
    treffer = _ZEILE.fullmatch(text)
    if not treffer:
        return Ingredient(zutat=text, rohtext=text)
    # „Zwiebel(n)“: Mehrzahl nur, wenn es mehr als eine ist
    zutat = re.sub(r"\((n|e|en|er|s)\)", "" if treffer["menge"] == "1" else r"\1", treffer["zutat"].strip())
    return Ingredient(menge=treffer["menge"], einheit=treffer["einheit"], zutat=zutat, rohtext=text)


def _og_image(url: str) -> str | None:
    """Extract og:image from HTML as fallback for recipe image."""
    try:
        with netz.kunde(10) as client:
            resp = client.get(url)
        if resp.status_code != 200:
            return None
        match = re.search(r'<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)', resp.text)
        if not match:
            match = re.search(r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:image', resp.text)
        return match.group(1) if match else None
    except Exception:
        return None


def extract_with_scrapers(url: str) -> Recipe:
    """Extract recipe from URL using recipe-scrapers library."""
    with netz.kunde() as client:
        resp = client.get(url)
        resp.raise_for_status()
    recipe = aus_html(resp.text, url)
    return recipe if recipe.bild_url else recipe.model_copy(update={"bild_url": _og_image(url)})


def aus_html(html: str, url: str = "") -> Recipe:
    """Rezept aus dem Quelltext einer Seite; ValueError oder Fehler von recipe-scrapers, wenn keins ausgezeichnet ist."""
    scraper = scrape_html(html, org_url=url or "https://unbekannt.invalid/", supported_only=False)

    title = ""
    try:
        title = scraper.title() or ""
    except Exception:
        pass

    image = None
    try:
        image = scraper.image()
    except Exception:
        pass

    ingredients_raw: list[str] = []
    try:
        ingredients_raw = scraper.ingredients() or []
    except Exception:
        pass

    steps: list[str] = []
    try:
        instructions = scraper.instructions_list()
        if instructions:
            steps = [s.strip() for s in instructions if s.strip()]
        else:
            raw = scraper.instructions()
            if raw:
                steps = [line.strip() for line in raw.splitlines() if line.strip()]
    except Exception:
        pass

    tags: list[str] = []
    try:
        tags = scraper.tags() or []
    except Exception:
        pass
    if not tags:
        try:
            tags = scraper.keywords() or []
        except Exception:
            pass
    if not tags:
        try:
            cat = scraper.category()
            if cat:
                tags = [cat]
        except Exception:
            pass

    kalorien = None
    try:
        nutrients = scraper.nutrients()
        kalorien = erste_zahl(nutrients.get("calories"))
    except Exception:
        pass

    lang = None
    try:
        lang = scraper.language()
    except Exception:
        pass

    portionen = None
    try:
        portionen = erste_zahl(scraper.yields())
    except Exception:
        pass

    zutaten = [zutat_aus_zeile(line) for line in ingredients_raw if line.strip()]
    if not title or not zutaten:
        raise ValueError("Kein Rezept auf der Seite ausgezeichnet")

    return Recipe(
        titel=title,
        bild_url=image,
        zutaten=zutaten,
        schritte=steps,
        tags=tags,
        quell_url=url or None,
        quell_typ="url" if url else "paste",
        portionen=portionen,
        kalorien=kalorien,
        sprache_quelle=lang,
    )
