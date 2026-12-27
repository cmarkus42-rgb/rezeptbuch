import pytest
import httpx
from unittest.mock import AsyncMock, MagicMock, patch

from app.services.dedup import check_duplicate

PB_URL = "http://localhost:8090"


def _make_response(items: list) -> MagicMock:
    resp = MagicMock(spec=httpx.Response)
    resp.json.return_value = {"items": items, "totalItems": len(items)}
    resp.raise_for_status = MagicMock()
    return resp


@pytest.mark.asyncio
async def test_no_duplicate():
    with patch("app.services.dedup.httpx.AsyncClient") as mock_client_cls:
        mock_client = AsyncMock()
        mock_client_cls.return_value.__aenter__.return_value = mock_client
        mock_client.get.return_value = _make_response([])

        is_dup, existing_id = await check_duplicate("https://example.com/recipe", PB_URL)

    assert is_dup is False
    assert existing_id is None


@pytest.mark.asyncio
async def test_duplicate_found():
    existing = {"id": "abc123", "quell_url": "https://example.com/recipe"}
    with patch("app.services.dedup.httpx.AsyncClient") as mock_client_cls:
        mock_client = AsyncMock()
        mock_client_cls.return_value.__aenter__.return_value = mock_client
        mock_client.get.return_value = _make_response([existing])

        is_dup, existing_id = await check_duplicate("https://example.com/recipe", PB_URL)

    assert is_dup is True
    assert existing_id == "abc123"


@pytest.mark.asyncio
async def test_screenshot_skips_check():
    # No HTTP call should be made for screenshots (url=None)
    with patch("app.services.dedup.httpx.AsyncClient") as mock_client_cls:
        is_dup, existing_id = await check_duplicate(None, PB_URL)
        mock_client_cls.assert_not_called()

    assert is_dup is False
    assert existing_id is None


@pytest.mark.asyncio
async def test_connection_error_returns_false(caplog):
    with patch("app.services.dedup.httpx.AsyncClient") as mock_client_cls:
        mock_client = AsyncMock()
        mock_client_cls.return_value.__aenter__.return_value = mock_client
        mock_client.get.side_effect = httpx.ConnectError("refused")

        import logging
        with caplog.at_level(logging.WARNING, logger="app.services.dedup"):
            is_dup, existing_id = await check_duplicate("https://example.com/recipe", PB_URL)

    assert is_dup is False
    assert existing_id is None
    assert "PocketBase nicht erreichbar" in caplog.text
