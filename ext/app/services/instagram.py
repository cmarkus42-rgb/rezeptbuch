import re
from pathlib import Path
from urllib.parse import urlparse

import httpx

from app.models import Ingredient, Recipe
from app.services import netz
from app.services.ollama_client import lies_json, ollama_generate

_PROMPT_PATH = Path(__file__).parent.parent / "prompts" / "extraction.txt"

_INSTAGRAM_DOMAINS = {"instagram.com", "www.instagram.com"}

_USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
)


def is_instagram_url(url: str) -> bool:
    """Return True if *url* points to an Instagram post or reel."""
    try:
        parsed = urlparse(url)
        if parsed.netloc not in _INSTAGRAM_DOMAINS:
            return False
        # Accept /p/<id>/, /reel/<id>/, /reels/<id>/
        return bool(re.match(r"/(p|reel|reels)/[^/]+", parsed.path))
    except Exception:
        return False


def extract_from_instagram(url: str, ollama_url: str, model: str, token: str = "") -> Recipe:
    """Try to extract a recipe from an Instagram post URL.

    Feasibility check first: if Instagram responds with a login wall or 4xx/5xx,
    raises an exception with error_type='instagram_login_wall' embedded in the
    message so the caller can surface the right hint to the user.
    """
    if not is_instagram_url(url):
        raise ValueError(f"Not an Instagram URL: {url}")

    headers = {
        "User-Agent": _USER_AGENT,
        "Accept-Language": "de-DE,de;q=0.9,en-US;q=0.8,en;q=0.7",
    }

    try:
        with netz.kunde(15) as client:
            resp = client.get(url, headers=headers)
    except httpx.RequestError as exc:
        raise ConnectionError(f"Instagram nicht erreichbar: {exc}") from exc

    # Login wall detection — Instagram returns 200 with a login page or 401/403
    if resp.status_code in (401, 403):
        raise PermissionError(
            "instagram_login_wall: Instagram blockiert den Zugriff. "
            "Bitte Screenshot schicken."
        )

    html = resp.text

    # Heuristic: login wall served as 200 OK
    login_indicators = [
        "login",
        "Log in to Instagram",
        "You must log in",
        "loginAction",
    ]
    if any(ind.lower() in html.lower() for ind in login_indicators):
        raise PermissionError(
            "instagram_login_wall: Instagram fordert Login. "
            "Bitte Screenshot schicken."
        )

    try:
        resp.raise_for_status()
    except httpx.HTTPStatusError as exc:
        raise RuntimeError(f"Instagram HTTP {resp.status_code}: {exc}") from exc

    # Try to extract caption from JSON-LD or meta tags
    caption = _extract_caption(html)
    if not caption:
        raise ValueError("Kein Caption-Text auf der Instagram-Seite gefunden.")

    system_prompt = _PROMPT_PATH.read_text(encoding="utf-8")
    raw = ollama_generate(ollama_url, model, caption, system=system_prompt, token=token, timeout=120.0)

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


def _extract_caption(html: str) -> str:
    """Extract Instagram post caption from HTML via meta tags or JSON-LD."""
    # og:description often contains the caption
    match = re.search(
        r'<meta[^>]+property=["\']og:description["\'][^>]+content=["\'](.*?)["\']',
        html,
        re.DOTALL,
    )
    if match:
        return match.group(1).strip()

    # Some layouts use name="description"
    match = re.search(
        r'<meta[^>]+name=["\']description["\'][^>]+content=["\'](.*?)["\']',
        html,
        re.DOTALL,
    )
    if match:
        return match.group(1).strip()

    # JSON-LD fallback
    match = re.search(r'"caption"\s*:\s*"((?:[^"\\]|\\.)*)"', html, re.DOTALL)
    if match:
        return match.group(1).replace("\\n", "\n").strip()

    return ""
