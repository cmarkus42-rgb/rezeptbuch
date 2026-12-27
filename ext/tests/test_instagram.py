import json
from unittest.mock import MagicMock, patch

import httpx
import pytest

from app.models import Recipe
from app.services.instagram import (
    _extract_caption,
    extract_from_instagram,
    is_instagram_url,
)

OLLAMA_URL = "http://127.0.0.1:11433"
MODEL = "gemma4:26b"

RECIPE_PAYLOAD = {
    "titel": "Pasta al Limone",
    "zutaten": [
        {"menge": "400", "einheit": "g", "zutat": "Spaghetti", "rohtext": "400g spaghetti"},
        {"menge": "2", "einheit": "Stk", "zutat": "Zitronen", "rohtext": "2 lemons"},
    ],
    "schritte": ["Nudeln kochen.", "Zitronensauce zubereiten.", "Vermengen."],
    "tags": ["Hauptgericht", "Italienisch"],
    "kalorien": 580,
    "sprache_quelle": "en",
}

SAMPLE_CAPTION = (
    "Creamy Lemon Pasta! 🍋\n"
    "400g spaghetti, 2 lemons, cream, parmesan.\n"
    "Cook pasta, make sauce, combine. Enjoy!"
)


# ---------------------------------------------------------------------------
# is_instagram_url
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "url,expected",
    [
        ("https://www.instagram.com/p/ABC123/", True),
        ("https://instagram.com/p/ABC123/", True),
        ("https://www.instagram.com/reel/ABC123/", True),
        ("https://www.instagram.com/reels/ABC123/", True),
        ("https://www.instagram.com/", False),
        ("https://www.instagram.com/username/", False),
        ("https://www.youtube.com/watch?v=abc", False),
        ("https://example.com/p/ABC123/", False),
        ("not-a-url", False),
    ],
)
def test_is_instagram_url(url, expected):
    assert is_instagram_url(url) == expected


# ---------------------------------------------------------------------------
# _extract_caption
# ---------------------------------------------------------------------------


def test_extract_caption_og_description():
    html = '<meta property="og:description" content="Test caption text here"/>'
    assert _extract_caption(html) == "Test caption text here"


def test_extract_caption_name_description():
    html = '<meta name="description" content="Fallback caption"/>'
    assert _extract_caption(html) == "Fallback caption"


def test_extract_caption_json_ld():
    html = '"caption": "JSON-LD caption text"'
    assert _extract_caption(html) == "JSON-LD caption text"


def test_extract_caption_empty():
    assert _extract_caption("<html><body>No caption here</body></html>") == ""


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _make_http_response(status_code: int = 200, text: str = "") -> MagicMock:
    resp = MagicMock(spec=httpx.Response)
    resp.status_code = status_code
    resp.text = text
    resp.raise_for_status = MagicMock()
    return resp


def _make_http_ctx(ig_resp):
    ctx = MagicMock()
    ctx.__enter__ = MagicMock(return_value=ctx)
    ctx.__exit__ = MagicMock(return_value=False)
    ctx.get.return_value = ig_resp
    return ctx


# ---------------------------------------------------------------------------
# extract_from_instagram — login wall (403)
# ---------------------------------------------------------------------------


def test_extract_from_instagram_403_raises_permission_error():
    url = "https://www.instagram.com/p/ABC123/"
    ig_resp = _make_http_response(status_code=403)

    with patch("app.services.instagram.netz.kunde") as mock_client_cls:
        mock_client_cls.return_value = _make_http_ctx(ig_resp)
        with pytest.raises(PermissionError, match="instagram_login_wall"):
            extract_from_instagram(url, OLLAMA_URL, MODEL)


def test_extract_from_instagram_login_wall_200():
    """200 OK but page contains login indicators."""
    url = "https://www.instagram.com/p/ABC123/"
    ig_resp = _make_http_response(
        status_code=200,
        text="<html><body>Log in to Instagram to see this post.</body></html>",
    )

    with patch("app.services.instagram.netz.kunde") as mock_client_cls:
        mock_client_cls.return_value = _make_http_ctx(ig_resp)
        with pytest.raises(PermissionError, match="instagram_login_wall"):
            extract_from_instagram(url, OLLAMA_URL, MODEL)


# ---------------------------------------------------------------------------
# extract_from_instagram — success path
# ---------------------------------------------------------------------------


def test_extract_from_instagram_returns_recipe():
    url = "https://www.instagram.com/p/ABC123/"
    ig_html = f'<meta property="og:description" content="{SAMPLE_CAPTION}"/>'
    ig_resp = _make_http_response(status_code=200, text=ig_html)

    with patch("app.services.instagram.netz.kunde") as mock_client_cls, \
         patch("app.services.instagram.ollama_generate", return_value=json.dumps(RECIPE_PAYLOAD)):
        mock_client_cls.return_value = _make_http_ctx(ig_resp)
        result = extract_from_instagram(url, OLLAMA_URL, MODEL)

    assert isinstance(result, Recipe)
    assert result.titel == "Pasta al Limone"
    assert result.quell_url == url
    assert result.quell_typ == "url"


def test_extract_from_instagram_maps_zutaten():
    url = "https://www.instagram.com/p/ABC123/"
    ig_html = f'<meta property="og:description" content="{SAMPLE_CAPTION}"/>'
    ig_resp = _make_http_response(status_code=200, text=ig_html)

    with patch("app.services.instagram.netz.kunde") as mock_client_cls, \
         patch("app.services.instagram.ollama_generate", return_value=json.dumps(RECIPE_PAYLOAD)):
        mock_client_cls.return_value = _make_http_ctx(ig_resp)
        result = extract_from_instagram(url, OLLAMA_URL, MODEL)

    assert len(result.zutaten) == 2
    assert result.zutaten[0].zutat == "Spaghetti"


# ---------------------------------------------------------------------------
# extract_from_instagram — error paths
# ---------------------------------------------------------------------------


def test_extract_from_instagram_raises_on_non_instagram_url():
    with pytest.raises(ValueError, match="Not an Instagram URL"):
        extract_from_instagram("https://example.com/recipe", OLLAMA_URL, MODEL)


def test_extract_from_instagram_raises_when_no_caption():
    url = "https://www.instagram.com/p/ABC123/"
    ig_resp = _make_http_response(status_code=200, text="<html><body>No meta tags here</body></html>")

    with patch("app.services.instagram.netz.kunde") as mock_client_cls:
        mock_client_cls.return_value = _make_http_ctx(ig_resp)
        with pytest.raises(ValueError, match="Kein Caption-Text"):
            extract_from_instagram(url, OLLAMA_URL, MODEL)


def test_extract_from_instagram_raises_on_no_json_from_ollama():
    url = "https://www.instagram.com/p/ABC123/"
    ig_html = f'<meta property="og:description" content="{SAMPLE_CAPTION}"/>'
    ig_resp = _make_http_response(status_code=200, text=ig_html)

    with patch("app.services.instagram.netz.kunde") as mock_client_cls, \
         patch("app.services.instagram.ollama_generate", return_value="Ich konnte kein Rezept finden."):
        mock_client_cls.return_value = _make_http_ctx(ig_resp)
        with pytest.raises(ValueError, match="No JSON found"):
            extract_from_instagram(url, OLLAMA_URL, MODEL)
