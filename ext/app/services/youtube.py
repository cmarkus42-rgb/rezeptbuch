import re
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from app.models import Ingredient, Recipe
from app.services.ollama_client import lies_json, ollama_generate

_PROMPT_PATH = Path(__file__).parent.parent / "prompts" / "extraction.txt"

_YT_DOMAINS = {"youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"}


def is_youtube_url(url: str) -> bool:
    """Return True if *url* points to a YouTube video."""
    try:
        parsed = urlparse(url)
        if parsed.netloc not in _YT_DOMAINS:
            return False
        if parsed.netloc == "youtu.be":
            return bool(parsed.path.strip("/"))
        # youtube.com — accept /watch, /shorts/, /embed/
        path = parsed.path.lstrip("/")
        return path.startswith(("watch", "shorts/", "embed/"))
    except Exception:
        return False


def _video_id(url: str) -> str | None:
    """Extract the YouTube video ID from a URL."""
    parsed = urlparse(url)
    if parsed.netloc == "youtu.be":
        return parsed.path.strip("/") or None
    qs = parse_qs(parsed.query)
    if "v" in qs:
        return qs["v"][0]
    # /shorts/<id> or /embed/<id>
    match = re.match(r"/(shorts|embed)/([^/?&]+)", parsed.path)
    if match:
        return match.group(2)
    return None


def _thumbnail_url(video_id: str) -> str:
    return f"https://img.youtube.com/vi/{video_id}/maxresdefault.jpg"


def _fetch_transcript(video_id: str) -> str:
    """Fetch transcript via youtube-transcript-api (preferred languages: de, en)."""
    from youtube_transcript_api import (  # type: ignore[import]
        NoTranscriptFound,
        TranscriptsDisabled,
        YouTubeTranscriptApi,
    )

    try:
        segments = YouTubeTranscriptApi().fetch(video_id, languages=["de", "en"])
    except NoTranscriptFound:
        # Fall back to any available language
        transcript_list = YouTubeTranscriptApi().list(video_id)
        transcript = next(iter(transcript_list))
        segments = transcript.fetch()
    except TranscriptsDisabled as exc:
        raise ValueError(f"Transcripts disabled for video {video_id}") from exc

    return " ".join(seg.text for seg in segments)


def _call_ollama(transcript: str, ollama_url: str, model: str, token: str = "") -> dict:
    system_prompt = _PROMPT_PATH.read_text(encoding="utf-8")
    raw = ollama_generate(ollama_url, model, transcript, system=system_prompt, token=token, timeout=120.0)
    return lies_json(raw)


def extract_from_youtube(url: str, ollama_url: str, model: str, token: str = "") -> Recipe:
    """Extract a recipe from a YouTube video URL.

    Strategy:
    1. Fetch subtitles via youtube-transcript-api (primary).
    2. TODO: If no subtitles are available, download audio with yt-dlp and
       transcribe with Whisper (optional fallback — not yet implemented).
    3. Send transcript to the language model using the standard extraction prompt.
    4. Build thumbnail URL from the video ID.
    """
    if not is_youtube_url(url):
        raise ValueError(f"Not a YouTube URL: {url}")

    video_id = _video_id(url)
    if not video_id:
        raise ValueError(f"Could not extract video ID from URL: {url}")

    transcript = _fetch_transcript(video_id)

    data = _call_ollama(transcript, ollama_url, model, token=token)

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
        bild_url=_thumbnail_url(video_id),
        zutaten=zutaten,
        schritte=data.get("schritte", []),
        tags=data.get("tags", []),
        portionen=data.get("portionen"),
        kalorien=data.get("kalorien"),
        sprache_quelle=data.get("sprache_quelle"),
        quell_url=url,
        quell_typ="url",
    )
