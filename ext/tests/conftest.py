"""Tests laufen mit eingerichteter KI, unabhängig von einer .env auf dem Rechner. Ohne KI: siehe test_ohne_ki.py."""
import pytest

from app.config import Settings, settings
from app.services import ollama_client


@pytest.fixture(autouse=True)
def _einstellungen(monkeypatch):
    for name, feld in Settings.model_fields.items():
        monkeypatch.setattr(settings, name, feld.default)
    monkeypatch.setattr(settings, "OLLAMA_URL", "http://ollama.invalid:11434")
    monkeypatch.setattr(settings, "OLLAMA_MODEL", "gemma4:26b")
    ollama_client._schlicht.clear()
