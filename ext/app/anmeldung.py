"""Prüft die Anmeldung am Rezeptbuch: Der Dienst ist öffentlich erreichbar, die Modelle sollen es nicht sein."""

import httpx
from fastapi import Header, HTTPException

from app.config import settings


async def angemeldet(authorization: str = Header("")) -> str:
    """Abhängigkeit für Endpunkte; gibt das geprüfte Token zurück."""
    if authorization:
        async with httpx.AsyncClient(timeout=10.0) as client:
            antwort = await client.post(
                f"{settings.POCKETBASE_URL.rstrip('/')}/api/collections/users/auth-refresh",
                headers={"Authorization": authorization},
            )
        if antwort.status_code == 200:
            return authorization
    raise HTTPException(status_code=401, detail="Bitte anmelden.")
