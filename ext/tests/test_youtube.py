from types import SimpleNamespace
import json
from unittest.mock import patch

import pytest

from app.models import Recipe
from app.services.youtube import (
    _thumbnail_url,
    _video_id,
    extract_from_youtube,
    is_youtube_url,
)

OLLAMA_URL = "http://127.0.0.1:11433"
MODEL = "gemma4:26b"

RECIPE_PAYLOAD = {
    "titel": "Spaghetti Carbonara",
    "zutaten": [
        {"menge": "400", "einheit": "g", "zutat": "Spaghetti", "rohtext": "400g spaghetti"},
        {"menge": "150", "einheit": "g", "zutat": "Speck", "rohtext": "150g pancetta"},
    ],
    "schritte": ["Nudeln kochen.", "Speck anbraten.", "Eier unterrühren."],
    "tags": ["Hauptgericht", "Italienisch"],
    "kalorien": 720,
    "sprache_quelle": "en",
}

SAMPLE_TRANSCRIPT = [SimpleNamespace(**s) for s in [
    {"text": "Today we make spaghetti carbonara.", "start": 0.0, "duration": 3.0},
    {"text": "You need 400g spaghetti and 150g pancetta.", "start": 3.0, "duration": 4.0},
    {"text": "Boil the pasta, fry the bacon, then mix in eggs.", "start": 7.0, "duration": 5.0},
]]


# ---------------------------------------------------------------------------
# is_youtube_url
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "url,expected",
    [
        ("https://www.youtube.com/watch?v=dQw4w9WgXcQ", True),
        ("https://youtube.com/watch?v=dQw4w9WgXcQ", True),
        ("https://youtu.be/dQw4w9WgXcQ", True),
        ("https://www.youtube.com/shorts/dQw4w9WgXcQ", True),
        ("https://www.youtube.com/embed/dQw4w9WgXcQ", True),
        ("https://m.youtube.com/watch?v=dQw4w9WgXcQ", True),
        ("https://www.youtube.com/", False),
        ("https://vimeo.com/123456789", False),
        ("https://example.com/recipe", False),
        ("not-a-url", False),
    ],
)
def test_is_youtube_url(url, expected):
    assert is_youtube_url(url) == expected


# ---------------------------------------------------------------------------
# _video_id
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "url,expected_id",
    [
        ("https://www.youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"),
        ("https://youtu.be/dQw4w9WgXcQ", "dQw4w9WgXcQ"),
        ("https://www.youtube.com/shorts/dQw4w9WgXcQ", "dQw4w9WgXcQ"),
        ("https://www.youtube.com/embed/dQw4w9WgXcQ", "dQw4w9WgXcQ"),
    ],
)
def test_video_id(url, expected_id):
    assert _video_id(url) == expected_id


# ---------------------------------------------------------------------------
# _thumbnail_url
# ---------------------------------------------------------------------------


def test_thumbnail_url():
    url = _thumbnail_url("dQw4w9WgXcQ")
    assert url == "https://img.youtube.com/vi/dQw4w9WgXcQ/maxresdefault.jpg"


# ---------------------------------------------------------------------------
# extract_from_youtube — success path
# ---------------------------------------------------------------------------


def test_extract_from_youtube_returns_recipe():
    yt_url = "https://www.youtube.com/watch?v=dQw4w9WgXcQ"

    with (
        patch("youtube_transcript_api.YouTubeTranscriptApi") as mock_yt_api,
        patch("app.services.youtube.ollama_generate", return_value=json.dumps(RECIPE_PAYLOAD)),
    ):
        mock_yt_api.return_value.fetch.return_value = SAMPLE_TRANSCRIPT
        result = extract_from_youtube(yt_url, OLLAMA_URL, MODEL)

    assert isinstance(result, Recipe)
    assert result.titel == "Spaghetti Carbonara"
    assert result.quell_url == yt_url
    assert result.bild_url == "https://img.youtube.com/vi/dQw4w9WgXcQ/maxresdefault.jpg"


def test_extract_from_youtube_maps_zutaten():
    yt_url = "https://www.youtube.com/watch?v=dQw4w9WgXcQ"

    with (
        patch("youtube_transcript_api.YouTubeTranscriptApi") as mock_yt_api,
        patch("app.services.youtube.ollama_generate", return_value=json.dumps(RECIPE_PAYLOAD)),
    ):
        mock_yt_api.return_value.fetch.return_value = SAMPLE_TRANSCRIPT
        result = extract_from_youtube(yt_url, OLLAMA_URL, MODEL)

    assert len(result.zutaten) == 2
    assert result.zutaten[0].zutat == "Spaghetti"
    assert result.zutaten[0].menge == "400"
    assert result.zutaten[0].einheit == "g"


def test_extract_from_youtube_metadata():
    yt_url = "https://youtu.be/dQw4w9WgXcQ"

    with (
        patch("youtube_transcript_api.YouTubeTranscriptApi") as mock_yt_api,
        patch("app.services.youtube.ollama_generate", return_value=json.dumps(RECIPE_PAYLOAD)),
    ):
        mock_yt_api.return_value.fetch.return_value = SAMPLE_TRANSCRIPT
        result = extract_from_youtube(yt_url, OLLAMA_URL, MODEL)

    assert result.kalorien == 720
    assert result.sprache_quelle == "en"
    assert "Hauptgericht" in result.tags


def test_extract_from_youtube_uses_transcript_text():
    """Transcript segments are joined and sent as the prompt to Ollama."""
    yt_url = "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
    captured: dict = {}

    def fake_generate(ollama_url, model, prompt, **kwargs):
        captured["prompt"] = prompt
        return json.dumps(RECIPE_PAYLOAD)

    with (
        patch("youtube_transcript_api.YouTubeTranscriptApi") as mock_yt_api,
        patch("app.services.youtube.ollama_generate", side_effect=fake_generate),
    ):
        mock_yt_api.return_value.fetch.return_value = SAMPLE_TRANSCRIPT
        extract_from_youtube(yt_url, OLLAMA_URL, MODEL)

    assert "spaghetti carbonara" in captured["prompt"].lower()


# ---------------------------------------------------------------------------
# extract_from_youtube — error paths
# ---------------------------------------------------------------------------


def test_extract_from_youtube_raises_on_non_youtube_url():
    with pytest.raises(ValueError, match="Not a YouTube URL"):
        extract_from_youtube("https://example.com/recipe", OLLAMA_URL, MODEL)


def test_extract_from_youtube_raises_on_transcripts_disabled():
    from youtube_transcript_api import TranscriptsDisabled  # type: ignore[import]

    yt_url = "https://www.youtube.com/watch?v=dQw4w9WgXcQ"

    with patch("youtube_transcript_api.YouTubeTranscriptApi") as mock_yt_api:
        mock_yt_api.return_value.fetch.side_effect = TranscriptsDisabled("dQw4w9WgXcQ")

        with pytest.raises(ValueError, match="Transcripts disabled"):
            extract_from_youtube(yt_url, OLLAMA_URL, MODEL)


def test_extract_from_youtube_no_json_raises():
    yt_url = "https://www.youtube.com/watch?v=dQw4w9WgXcQ"

    with (
        patch("youtube_transcript_api.YouTubeTranscriptApi") as mock_yt_api,
        patch("app.services.youtube.ollama_generate", return_value="Ich konnte kein Rezept finden."),
    ):
        mock_yt_api.return_value.fetch.return_value = SAMPLE_TRANSCRIPT

        with pytest.raises(ValueError, match="No JSON found"):
            extract_from_youtube(yt_url, OLLAMA_URL, MODEL)
