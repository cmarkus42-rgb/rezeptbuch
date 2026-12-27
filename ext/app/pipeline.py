import asyncio
import json
import logging
from pathlib import Path

from app.config import Settings
from app.models import ExtractRequest, ExtractResponse, Recipe
from app.services.converter import convert_to_metric
from app.services.dedup import check_duplicate
from app.services.scraper import extract_with_scrapers, validate_url
from app.services.translator import translate_recipe
from app.services.freetext import extract_from_text
from app.services.instagram import extract_from_instagram, is_instagram_url
from app.services.youtube import extract_from_youtube, is_youtube_url

# In dev: ext/app/pipeline.py → ../../store (3 levels up)
# In Docker: /app/app/pipeline.py → /app/store (2 levels up)
_STORE_DIR_CANDIDATES = [
    Path(__file__).parent.parent.parent / "store",  # dev (repo root)
    Path(__file__).parent.parent / "store",          # Docker (/app/store)
]
_STORE_DIR = next((p for p in _STORE_DIR_CANDIDATES if p.exists()), _STORE_DIR_CANDIDATES[0])
_TAGSET_PATH = _STORE_DIR / "tagset.json"
_SYNONYMS_PATH = _STORE_DIR / "synonyms.json"

_VALID_TAGS: set[str] = set()
if _TAGSET_PATH.exists():
    _raw = json.loads(_TAGSET_PATH.read_text(encoding="utf-8"))
    for values in _raw.values():
        _VALID_TAGS.update(values)

# Reverse lookup: lowercase synonym → canonical tag
_SYNONYM_TO_TAG: dict[str, str] = {}
if _SYNONYMS_PATH.exists():
    _syn_raw = json.loads(_SYNONYMS_PATH.read_text(encoding="utf-8"))
    for canonical, synonyms in _syn_raw.items():
        for syn in synonyms:
            _SYNONYM_TO_TAG[syn.lower()] = canonical

try:
    from app.services.llm import extract_with_llm, tag_recipe

    _HAS_LLM = True
except ImportError:
    _HAS_LLM = False

logger = logging.getLogger(__name__)

_MIN_TAGS_FOR_SKIP_LLM = 3


def _map_tags_via_synonyms(raw_tags: list[str]) -> list[str]:
    """Map raw tags (e.g. from scraper) to canonical tags via synonym lookup.

    Case-insensitive exact match on array elements.
    Returns deduplicated list of canonical tags.
    """
    mapped: list[str] = []
    for t in raw_tags:
        canonical = _SYNONYM_TO_TAG.get(t.lower().strip())
        if canonical and canonical not in mapped:
            mapped.append(canonical)
    return mapped


def _normalize_tags(tags: list[str]) -> list[str]:
    """Validate tags against canonical tagset, drop unknowns."""
    normalized = []
    for t in tags:
        if t in _VALID_TAGS and t not in normalized:
            normalized.append(t)
        else:
            # Try synonym lookup as second chance
            canonical = _SYNONYM_TO_TAG.get(t.lower().strip())
            if canonical and canonical not in normalized:
                normalized.append(canonical)
    return normalized


async def _enrich_tags_with_llm(
    recipe: Recipe, source_tags: list[str], settings: Settings
) -> list[str]:
    """Call LLM to classify recipe into canonical tags. Returns validated tag list."""
    if not _HAS_LLM or not settings.ki:
        return recipe.tags or []
    try:
        llm_tags = await asyncio.to_thread(
            tag_recipe, recipe, source_tags, settings.LLM_URL, settings.LLM_MODEL, settings.LLM_TOKEN
        )
        return _normalize_tags(llm_tags)
    except Exception as exc:
        logger.warning("LLM-Tagging fehlgeschlagen (behalte bestehende Tags): %s", exc)
        return recipe.tags or []


async def extract_recipe(request: ExtractRequest, settings: Settings) -> ExtractResponse:
    # a) Freetext path — skip URL validation and duplicate check
    if request.text:
        try:
            recipe = await asyncio.to_thread(
                extract_from_text,
                request.text,
                settings.LLM_URL,
                settings.LLM_MODEL,
                settings.LLM_TOKEN,
                request.gesprochen,
            )
        except ValueError as exc:
            return ExtractResponse(
                status="error",
                error_type="no_recipe_in_text",
                message=str(exc),
            )
        except Exception as exc:
            logger.error("Freitext-Extraktion fehlgeschlagen: %s", exc)
            return ExtractResponse(
                status="error",
                error_type="extraction_failed",
                message=str(exc),
            )
        # Tag normalization + LLM enrichment
        source_tags = list(recipe.tags) if recipe.tags else []
        normalized = _normalize_tags(source_tags)
        if len(normalized) < _MIN_TAGS_FOR_SKIP_LLM:
            normalized = await _enrich_tags_with_llm(recipe, source_tags, settings)
        recipe = recipe.model_copy(update={"tags": normalized})
        # Translation
        if recipe.sprache_quelle != "de":
            try:
                recipe = await asyncio.to_thread(
                    translate_recipe, recipe, settings.LLM_URL, settings.LLM_MODEL, settings.LLM_TOKEN
                )
            except Exception as exc:
                logger.error("Übersetzung fehlgeschlagen: %s", exc)
                return ExtractResponse(
                    status="error",
                    error_type="translation_failed",
                    message=str(exc),
                )
        # Metric conversion
        try:
            recipe = recipe.model_copy(update={"zutaten": convert_to_metric(recipe.zutaten)})
        except Exception as exc:
            logger.error("Metrik-Konvertierung fehlgeschlagen: %s", exc)
            return ExtractResponse(
                status="error",
                error_type="conversion_failed",
                message=str(exc),
            )
        return ExtractResponse(status="ok", recipe=recipe)

    if not request.url:
        return ExtractResponse(
            status="error",
            error_type="missing_input",
            message="Bitte URL oder Text angeben.",
        )

    # b) URL validation (sync — run in thread)
    valid, url_error = await asyncio.to_thread(validate_url, request.url)
    if not valid:
        return ExtractResponse(
            status="error",
            error_type="unreachable",
            message=f"URL nicht erreichbar: {url_error}",
        )

    # b) Duplicate check
    try:
        is_dup, existing_id = await check_duplicate(request.url, settings.POCKETBASE_URL)
        if is_dup:
            return ExtractResponse(
                status="duplicate",
                error_type="duplicate",
                existing_id=existing_id,
                message="Rezept bereits vorhanden",
            )
    except Exception as exc:
        logger.warning("Duplikat-Check fehlgeschlagen (wird ignoriert): %s", exc)

    # c) Extraction: YouTube → Instagram → scraper → LLM fallback
    recipe: Recipe | None = None
    if is_youtube_url(request.url):
        try:
            recipe = await asyncio.to_thread(
                extract_from_youtube,
                request.url,
                settings.LLM_URL,
                settings.LLM_MODEL,
                settings.LLM_TOKEN,
            )
        except Exception as yt_exc:
            logger.error("YouTube-Extraktion fehlgeschlagen: %s", yt_exc)
            return ExtractResponse(
                status="error",
                error_type="extraction_failed",
                message=str(yt_exc),
            )
    elif is_instagram_url(request.url):
        try:
            recipe = await asyncio.to_thread(
                extract_from_instagram,
                request.url,
                settings.LLM_URL,
                settings.LLM_MODEL,
                settings.LLM_TOKEN,
            )
        except PermissionError as ig_exc:
            # Login wall — tell user to send a screenshot instead
            return ExtractResponse(
                status="error",
                error_type="instagram_login_wall",
                message=str(ig_exc),
            )
        except Exception as ig_exc:
            logger.error("Instagram-Extraktion fehlgeschlagen: %s", ig_exc)
            return ExtractResponse(
                status="error",
                error_type="extraction_failed",
                message=str(ig_exc),
            )
    else:
        try:
            recipe = await asyncio.to_thread(extract_with_scrapers, request.url)
        except Exception as scraper_exc:
            logger.info("Scraper fehlgeschlagen, versuche LLM-Fallback: %s", scraper_exc)
            if _HAS_LLM:
                try:
                    recipe = await asyncio.to_thread(
                        extract_with_llm,
                        request.url,
                        settings.LLM_URL,
                        settings.LLM_MODEL,
                        settings.LLM_TOKEN,
                    )
                except Exception as llm_exc:
                    logger.error("LLM-Extraktion fehlgeschlagen: %s", llm_exc)
                    return ExtractResponse(
                        status="error",
                        error_type="extraction_failed",
                        message=str(llm_exc),
                    )
            else:
                return ExtractResponse(
                    status="error",
                    error_type="no_recipe",
                    message=str(scraper_exc),
                )

    if recipe is None:
        return ExtractResponse(
            status="error",
            error_type="no_recipe",
            message="Kein Rezept gefunden",
        )

    # d-pre) Fallback: extract og:image if recipe has no image
    if not recipe.bild_url and request.url:
        from app.services.scraper import _og_image
        og = await asyncio.to_thread(_og_image, request.url)
        if og:
            recipe = recipe.model_copy(update={"bild_url": og})

    try:
        recipe = await veredle(recipe, settings)
    except Exception as exc:
        logger.error("Aufbereitung fehlgeschlagen: %s", exc)
        return ExtractResponse(status="error", error_type="translation_failed", message=str(exc))
    return ExtractResponse(status="ok", recipe=recipe)


async def veredle(recipe: Recipe, settings: Settings) -> Recipe:
    """Katalog-Tags, Übersetzung ins Deutsche, europäische Maße."""
    # Synonyms and tags that are already canonical first, LLM only if too few
    source_tags = list(recipe.tags) if recipe.tags else []
    tags = list(dict.fromkeys(_map_tags_via_synonyms(source_tags) + _normalize_tags(source_tags)))
    if len(tags) < _MIN_TAGS_FOR_SKIP_LLM:
        llm_tags = await _enrich_tags_with_llm(recipe.model_copy(update={"tags": []}), source_tags, settings)
        tags = list(dict.fromkeys(tags + llm_tags))
    if recipe.sprache_quelle != "de" and settings.ki:  # ohne KI bleibt es in seiner Sprache, sichern lässt es sich trotzdem
        recipe = await asyncio.to_thread(
            translate_recipe, recipe, settings.LLM_URL, settings.LLM_MODEL, settings.LLM_TOKEN
        )
    # Tags zuletzt: Die Übersetzung würde sie verändern
    return recipe.model_copy(update={"tags": tags, "zutaten": convert_to_metric(recipe.zutaten)})
