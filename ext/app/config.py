from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # Text: Extraktion, Übersetzung, Tags. Jeder Dienst mit OpenAI-Schnittstelle (Adresse endet auf /v1).
    # Leer: Ollama macht alles. Ist auch OLLAMA_URL leer, läuft das Buch ohne KI.
    LLM_URL: str = ""
    LLM_MODEL: str = ""
    LLM_TOKEN: str = ""
    # Modell für Fotos bei demselben Dienst; leer: LLM_MODEL. Gilt nur ohne OLLAMA_URL.
    LLM_FOTO_MODEL: str = ""
    # Fotos, und Ersatz für Text, wenn LLM_URL nicht antwortet
    OLLAMA_URL: str = ""
    OLLAMA_MODEL: str = ""
    OLLAMA_TOKEN: str = ""
    # Spracherkennung mit OpenAI-Schnittstelle (/audio/transcriptions)
    SPRACHE_URL: str = ""
    SPRACHE_MODEL: str = "whisper-1"
    SPRACHE_TOKEN: str = ""
    # Statt SPRACHE_URL: Geheimnis eines Helfers, der Aufnahmen abholt, weil der Server ihn nicht erreicht
    DIKTAT_TOKEN: str = ""
    POCKETBASE_URL: str = "http://127.0.0.1:8090"
    EXT_PORT: int = 8042

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"

    @property
    def ki(self) -> bool:
        return bool(self.LLM_URL or self.OLLAMA_URL)

    @property
    def foto(self) -> tuple[str, str, str]:
        """Adresse, Modell und Token für Bilder."""
        if self.OLLAMA_URL:
            return self.OLLAMA_URL, self.OLLAMA_MODEL, self.OLLAMA_TOKEN
        return self.LLM_URL, self.LLM_FOTO_MODEL or self.LLM_MODEL, self.LLM_TOKEN


settings = Settings()
