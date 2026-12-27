import logging
import urllib.parse

import httpx

logger = logging.getLogger(__name__)


async def check_duplicate(
    url: str | None, pocketbase_url: str
) -> tuple[bool, str | None]:
    """Check whether a recipe with the given URL already exists in PocketBase.

    Returns:
        (True, existing_id)  if a duplicate is found
        (False, None)        if no duplicate, URL is None (screenshot), or PocketBase unreachable
    """
    if not url:
        # Screenshots have no URL — dedup not possible
        return False, None

    safe_url = url.replace("\\", "\\\\").replace('"', '\\"')
    filter_expr = f'(quell_url="{safe_url}")'
    params = {"filter": filter_expr, "perPage": 1}
    endpoint = f"{pocketbase_url.rstrip('/')}/api/collections/recipes/records"

    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.get(endpoint, params=params)
            response.raise_for_status()
            data = response.json()
            items = data.get("items", [])
            if items:
                return True, items[0]["id"]
            return False, None
    except httpx.ConnectError as exc:
        logger.warning("PocketBase nicht erreichbar, kein Duplikat-Check: %s", exc)
        return False, None
    except httpx.HTTPError as exc:
        logger.warning("PocketBase HTTP-Fehler beim Duplikat-Check: %s", exc)
        return False, None
