import json
from unittest.mock import MagicMock, patch

import httpx
import pytest

from app.models import Recipe
from app.services import llm
from app.services.llm import clean_html, extract_with_llm

OLLAMA_URL = "http://127.0.0.1:11433"
MODEL = "gemma4:26b"

RECIPE_PAYLOAD = {
    "titel": "Spaghetti Bolognese",
    "zutaten": [
        {"menge": "500", "einheit": "g", "zutat": "Hackfleisch", "rohtext": "500g ground beef"},
        {"menge": "400", "einheit": "g", "zutat": "Tomaten", "rohtext": "400g canned tomatoes"},
    ],
    "schritte": ["Hackfleisch anbraten.", "Tomaten hinzufügen.", "30 Minuten köcheln."],
    "tags": ["Hauptgericht", "Italienisch"],
    "kalorien": 650,
    "sprache_quelle": "en",
}

SAMPLE_HTML = """
<html>
<head><style>body { color: red; }</style></head>
<body>
  <nav>Navigation</nav>
  <header>Site Header</header>
  <main>
    <h1>Spaghetti Bolognese</h1>
    <p>A classic Italian dish.</p>
    <ul>
      <li>500g ground beef</li>
      <li>400g canned tomatoes</li>
    </ul>
  </main>
  <footer>Copyright 2026</footer>
  <script>alert('tracking');</script>
</body>
</html>
"""


# ---------------------------------------------------------------------------
# clean_html
# ---------------------------------------------------------------------------


def test_clean_html_removes_script():
    result = clean_html(SAMPLE_HTML)
    assert "alert" not in result
    assert "tracking" not in result


def test_clean_html_removes_style():
    result = clean_html(SAMPLE_HTML)
    assert "color: red" not in result


def test_clean_html_removes_nav_header_footer():
    result = clean_html(SAMPLE_HTML)
    assert "Navigation" not in result
    assert "Site Header" not in result
    assert "Copyright 2026" not in result


def test_clean_html_keeps_main_content():
    result = clean_html(SAMPLE_HTML)
    assert "Spaghetti Bolognese" in result
    assert "classic Italian dish" in result
    assert "500g ground beef" in result


def test_clean_html_plain_text_no_tags():
    result = clean_html("<p>Hello <b>World</b></p>")
    assert "<" not in result
    assert "Hello" in result
    assert "World" in result


# ---------------------------------------------------------------------------
# extract_with_llm — helpers
# ---------------------------------------------------------------------------


def _make_http_response(html: str = SAMPLE_HTML, status: int = 200) -> MagicMock:
    resp = MagicMock(spec=httpx.Response)
    resp.text = html
    resp.raise_for_status = MagicMock()
    return resp


def _make_http_ctx(resp):
    ctx = MagicMock()
    ctx.__enter__ = MagicMock(return_value=ctx)
    ctx.__exit__ = MagicMock(return_value=False)
    ctx.get.return_value = resp
    return ctx


# ---------------------------------------------------------------------------
# extract_with_llm — success path
# ---------------------------------------------------------------------------


def test_extract_with_llm_returns_recipe():
    with patch("app.services.llm.netz.kunde") as mock_client_cls, \
         patch("app.services.llm.ollama_generate", return_value=json.dumps(RECIPE_PAYLOAD)):
        mock_client_cls.return_value = _make_http_ctx(_make_http_response())
        result = extract_with_llm("http://example.com/recipe", OLLAMA_URL, MODEL)

    assert isinstance(result, Recipe)
    assert result.titel == "Spaghetti Bolognese"
    assert result.quell_url == "http://example.com/recipe"
    assert result.quell_typ == "url"


def test_extract_with_llm_maps_zutaten():
    with patch("app.services.llm.netz.kunde") as mock_client_cls, \
         patch("app.services.llm.ollama_generate", return_value=json.dumps(RECIPE_PAYLOAD)):
        mock_client_cls.return_value = _make_http_ctx(_make_http_response())
        result = extract_with_llm("http://example.com/recipe", OLLAMA_URL, MODEL)

    assert len(result.zutaten) == 2
    assert result.zutaten[0].zutat == "Hackfleisch"
    assert result.zutaten[0].menge == "500"
    assert result.zutaten[0].einheit == "g"
    assert result.zutaten[0].rohtext == "500g ground beef"


def test_extract_with_llm_maps_metadata():
    with patch("app.services.llm.netz.kunde") as mock_client_cls, \
         patch("app.services.llm.ollama_generate", return_value=json.dumps(RECIPE_PAYLOAD)):
        mock_client_cls.return_value = _make_http_ctx(_make_http_response())
        result = extract_with_llm("http://example.com/recipe", OLLAMA_URL, MODEL)

    assert result.kalorien == 650
    assert result.sprache_quelle == "en"
    assert "Hauptgericht" in result.tags


# ---------------------------------------------------------------------------
# extract_with_llm — JSON embedded in prose (regex fallback)
# ---------------------------------------------------------------------------


def test_extract_with_llm_json_regex_fallback():
    prose_response = "Sure, here is the recipe: " + json.dumps(RECIPE_PAYLOAD) + " Hope that helps!"

    with patch("app.services.llm.netz.kunde") as mock_client_cls, \
         patch("app.services.llm.ollama_generate", return_value=prose_response):
        mock_client_cls.return_value = _make_http_ctx(_make_http_response())
        result = extract_with_llm("http://example.com/recipe", OLLAMA_URL, MODEL)

    assert result.titel == "Spaghetti Bolognese"


# ---------------------------------------------------------------------------
# extract_with_llm — no JSON at all raises ValueError
# ---------------------------------------------------------------------------


def test_extract_with_llm_no_json_raises():
    with patch("app.services.llm.netz.kunde") as mock_client_cls, \
         patch("app.services.llm.ollama_generate", return_value="Ich konnte kein Rezept finden."):
        mock_client_cls.return_value = _make_http_ctx(_make_http_response())
        with pytest.raises(ValueError, match="No JSON found"):
            extract_with_llm("http://example.com/recipe", OLLAMA_URL, MODEL)


@pytest.mark.parametrize("antwort", [
    '{"tags": ["salat", "vegan"]}',
    '["salat", "vegan"]',
    '[{"Gericht-Typ": "salat", "Ernaehrung": ["vegan"]}]',
    'Gern: ["salat", "vegan"]',
])
def test_tags_in_jeder_form(monkeypatch, antwort):
    monkeypatch.setattr(llm, "ollama_generate", lambda *a, **k: antwort)
    rezept = Recipe(titel="Salat", zutaten=[], schritte=[], tags=[], quell_url=None, quell_typ="paste")
    assert llm.tag_recipe(rezept, [], "u", "m") == ["salat", "vegan"]
