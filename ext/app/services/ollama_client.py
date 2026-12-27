"""Shared LLM HTTP client: Ollama API or OpenAI-compatible API (vLLM), chosen by URL."""

import json
import logging
import re

import httpx

from app.config import settings

logger = logging.getLogger(__name__)


def ollama_headers(token: str = "") -> dict[str, str]:
    """Return JSON headers, including Bearer auth if token is set."""
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return headers


class KeineKi(RuntimeError):
    """Es ist kein Sprachmodell eingerichtet. Kein ValueError: der hieße „nichts gefunden“."""

    def __init__(self) -> None:
        super().__init__("In diesem Rezeptbuch ist keine KI eingerichtet.")


# Dienste, die unsere Zusätze ablehnen (Denken aus, Temperatur, festes Schema): gemerkt, damit es nur einmal schiefgeht
_schlicht: set[tuple[str, str]] = set()


def _openai_generate(
    url: str, model: str, prompt: str, system: str, token: str, timeout: float, schema: dict | None = None, images: list[str] | None = None
) -> str:
    """Call an OpenAI-compatible /chat/completions endpoint, thinking switched off where the server knows how."""
    inhalt: str | list = prompt
    if images:
        inhalt = [{"type": "text", "text": prompt}] + [
            {"type": "image_url", "image_url": {"url": f"data:{_bildtyp(b)};base64,{b}"}} for b in images
        ]
    messages = [{"role": "system", "content": system}] if system else []
    grund = {"model": model, "messages": [*messages, {"role": "user", "content": inhalt}]}
    voll = grund | {"chat_template_kwargs": {"enable_thinking": False}}
    if schema:
        voll |= {
            "temperature": 0.2,
            "response_format": {"type": "json_schema", "json_schema": {"name": "antwort", "schema": schema, "strict": True}},
        }
        form = f"Antworte nur mit JSON nach diesem Schema: {json.dumps(schema, ensure_ascii=False)}"
        grund = grund | {"messages": [{"role": "system", "content": f"{system}\n\n{form}".strip()}, {"role": "user", "content": inhalt}]}
    with httpx.Client(timeout=httpx.Timeout(timeout, connect=4.0)) as client:
        def schicke(payload: dict) -> httpx.Response:
            return client.post(f"{url}/chat/completions", json=payload, headers=ollama_headers(token))

        if (url, model) in _schlicht:
            resp = schicke(grund)
        else:
            resp = schicke(voll)
            if resp.status_code in (400, 422):
                resp = schicke(grund)
                if resp.is_success:
                    _schlicht.add((url, model))
        resp.raise_for_status()
        text = resp.json()["choices"][0]["message"]["content"] or ""
    return re.sub(r"^\s*<think>.*?</think>\s*", "", text, flags=re.S)


def _bildtyp(b64: str) -> str:
    return "image/png" if b64.startswith("iVBOR") else "image/webp" if b64.startswith("UklGR") else "image/jpeg"


def ollama_generate(
    ollama_url: str,
    model: str,
    prompt: str,
    system: str = "",
    token: str = "",
    timeout: float = 180.0,
    images: list[str] | None = None,
    think: bool | None = False,
    schema: dict | None = None,
) -> str:
    """Generate text and return the response.

    Thinking is off by default: Gemma otherwise takes minutes for one recipe. ``None`` keeps the model's default.
    ``schema`` forces JSON of that shape.

    URLs ending in ``/v1`` use the OpenAI-compatible API. If that server is busy or
    down, the request is repeated once with the configured Ollama model, if there is one.
    """
    if not ollama_url:  # kein eigener Dienst für Text eingetragen
        ollama_url, model, token = settings.OLLAMA_URL, settings.OLLAMA_MODEL, settings.OLLAMA_TOKEN
    if not ollama_url:
        raise KeineKi
    if ollama_url.rstrip("/").endswith("/v1"):
        try:
            return _openai_generate(ollama_url.rstrip("/"), model, prompt, system, token, timeout, schema, images)
        except httpx.HTTPError as exc:
            if not settings.OLLAMA_URL:
                raise
            logger.warning("%s nicht verfügbar (%s), weiche auf %s aus", model, exc, settings.OLLAMA_MODEL)
            ollama_url, model, token = settings.OLLAMA_URL, settings.OLLAMA_MODEL, settings.OLLAMA_TOKEN

    payload: dict = {
        "model": model,
        "prompt": prompt,
        "stream": False,
    }
    if system:
        payload["system"] = system
    if images:
        payload["images"] = images
    if think is not None:
        payload["think"] = think
    if schema:
        payload |= {"format": schema, "options": {"temperature": 0.2}}

    with httpx.Client(timeout=timeout) as client:
        resp = client.post(
            f"{ollama_url.rstrip('/')}/api/generate",
            json=payload,
            headers=ollama_headers(token),
        )
        resp.raise_for_status()
        return resp.json().get("response", "")


def lies_json(antwort: str) -> dict:
    """JSON-Objekt aus einer Modellantwort, auch im Codeblock oder mit rohen Zeilenumbrüchen; sonst ValueError."""
    von, bis = antwort.find("{"), antwort.rfind("}")
    if not 0 <= von < bis:
        raise ValueError(f"No JSON found in model response: {antwort[:200]}")
    daten = json.loads(antwort[von : bis + 1], strict=False)
    if not isinstance(daten, dict):
        raise ValueError("Kein JSON-Objekt")
    return daten
