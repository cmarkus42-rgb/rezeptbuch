import asyncio

import httpx
from fastapi import APIRouter, Depends, HTTPException, UploadFile
from pydantic import BaseModel, Field

from app.anmeldung import angemeldet
from app.config import settings
from app.models import ExtractRequest, ExtractResponse
from app.pipeline import extract_recipe as _pipeline_extract
from app.services.screenshot import extract_from_image

router = APIRouter(prefix="/api", tags=["extract"], dependencies=[Depends(angemeldet)])
MAX_BILD = 20 * 1024 * 1024


@router.post("/extract", response_model=ExtractResponse)
async def extract_recipe(request: ExtractRequest) -> ExtractResponse:
    return await _pipeline_extract(request, settings)


class TextExtractRequest(BaseModel):
    text: str


@router.post("/extract/text", response_model=ExtractResponse)
async def extract_recipe_from_text(request: TextExtractRequest) -> ExtractResponse:
    """Extract a recipe from pasted plain text."""
    return await _pipeline_extract(ExtractRequest(text=request.text), settings)


@router.post("/extract/image", response_model=ExtractResponse)
async def extract_recipe_from_image(file: UploadFile) -> ExtractResponse:
    """Extract a recipe from an uploaded image (screenshot).

    Accepts any image format supported by the configured model (JPEG, PNG, WebP), up to 20 MB.
    """
    content_type = file.content_type or ""
    if not content_type.startswith("image/"):
        raise HTTPException(status_code=415, detail="Nur Bilddateien erlaubt (image/*).")

    image_data = await file.read(MAX_BILD + 1)
    if len(image_data) > MAX_BILD:
        raise HTTPException(status_code=413, detail="Das Bild ist zu groß. Bitte höchstens 20 MB.")
    if not image_data:
        raise HTTPException(status_code=400, detail="Leere Datei.")

    try:
        recipe = await asyncio.to_thread(
            extract_from_image,
            image_data,
            *settings.foto,
        )
    except ValueError as exc:
        return ExtractResponse(
            status="error",
            error_type="no_recipe_in_image",
            message=str(exc),
        )
    except Exception as exc:
        return ExtractResponse(
            status="error",
            error_type="extraction_failed",
            message=str(exc),
        )

    return ExtractResponse(status="ok", recipe=recipe)


class AutotagRequest(BaseModel):
    recipe_id: str = Field(pattern=r"^[a-z0-9]{15}$")


class AutotagResponse(BaseModel):
    status: str
    tags: list[str] = []
    message: str = ""


@router.post("/autotag", response_model=AutotagResponse)
async def autotag_recipe(request: AutotagRequest) -> AutotagResponse:
    """Suggest canonical tags for an existing recipe via LLM."""
    from app.models import Ingredient, Recipe
    from app.pipeline import _enrich_tags_with_llm, _map_tags_via_synonyms

    endpoint = f"{settings.POCKETBASE_URL.rstrip('/')}/api/collections/recipes/records/{request.recipe_id}"
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(endpoint)
            resp.raise_for_status()
            data = resp.json()
    except Exception as exc:
        return AutotagResponse(status="error", message=f"Rezept nicht ladbar: {exc}")

    zutaten = [
        Ingredient(
            menge=z.get("menge"),
            einheit=z.get("einheit"),
            zutat=z.get("zutat", ""),
            rohtext=z.get("rohtext", z.get("zutat", "")),
        )
        for z in (data.get("zutaten") or [])
    ]
    recipe = Recipe(
        titel=data.get("titel", ""),
        zutaten=zutaten,
        schritte=data.get("schritte") or [],
        tags=data.get("tags") or [],
        quell_url=data.get("quell_url"),
        quell_typ=data.get("quell_typ", "url"),
    )

    source_tags = list(recipe.tags) if recipe.tags else []
    synonym_tags = _map_tags_via_synonyms(source_tags)
    llm_tags = await _enrich_tags_with_llm(recipe, source_tags, settings)

    merged: list[str] = []
    for t in synonym_tags + llm_tags:
        if t not in merged:
            merged.append(t)

    return AutotagResponse(status="ok", tags=merged)
