from typing import Literal
from pydantic import BaseModel, ConfigDict


class Ingredient(BaseModel):
    model_config = ConfigDict(coerce_numbers_to_str=True)  # Modelle schreiben Mengen mal als Zahl, mal als Text

    menge: str | None = None
    einheit: str | None = None
    zutat: str
    rohtext: str


class Recipe(BaseModel):
    titel: str
    bild_url: str | None = None
    zutaten: list[Ingredient] = []
    schritte: list[str] = []
    tags: list[str] = []
    quell_url: str | None = None
    quell_typ: Literal["url", "screenshot", "paste", "manual"] = "url"
    kalorien: int | None = None
    portionen: int | None = None
    sprache_quelle: str | None = None


class Entwurf(Recipe):
    """Rezept vor dem Speichern; das Titelbild reist als data:-Adresse mit."""

    bild_daten: str | None = None


class ExtractRequest(BaseModel):
    url: str | None = None
    text: str | None = None
    gesprochen: bool = False  # frei diktiert: Versprecher und Verhörtes erwarten
    source_type: str = "auto"


class ExtractResponse(BaseModel):
    status: Literal["ok", "duplicate", "error"]
    recipe: Recipe | None = None
    error_type: str | None = None
    message: str | None = None
    existing_id: str | None = None
