"""Abrufe fremder Adressen. Der Dienst steht im eigenen Netz, darum darf niemand ihn auf interne Rechner lenken.

Der Name wird genau einmal aufgelöst, geprüft und dann die geprüfte Adresse angesprochen. Sonst könnte ein Name bei
der Prüfung öffentlich und beim Verbinden intern antworten. Das gilt auch für jede Weiterleitung.
"""

import asyncio
import ipaddress
import socket

import httpx

_KOPF = {"User-Agent": "Mozilla/5.0", "Accept-Language": "de,en;q=0.7"}
# Keine Verbindung wiederverwenden: Zwei Namen können auf derselben Adresse liegen
_EINZELN = httpx.Limits(max_keepalive_connections=0)


class NichtOeffentlich(httpx.RequestError):
    """Die Adresse zeigt auf einen internen Rechner."""


def _oeffentlich(adresse: str) -> bool:
    ip = ipaddress.ip_address(adresse.split("%")[0])
    ip = getattr(ip, "ipv4_mapped", None) or ip  # ::ffff:127.0.0.1
    return ip.is_global and not ip.is_multicast


def _gezielt(anfrage: httpx.Request) -> httpx.Request:
    """Dieselbe Anfrage, aber an die geprüfte Adresse; Host-Kopf und Zertifikatsprüfung behalten den Namen."""
    name = anfrage.url.host
    try:
        adressen = list(dict.fromkeys(e[4][0] for e in socket.getaddrinfo(name, None, type=socket.SOCK_STREAM)))
    except (OSError, UnicodeError) as exc:
        raise httpx.ConnectError("Adresse nicht gefunden", request=anfrage) from exc
    if not adressen or not all(map(_oeffentlich, adressen)):
        raise NichtOeffentlich("Diese Adresse ist nicht öffentlich.", request=anfrage)
    ziel = next((a for a in adressen if ":" not in a), adressen[0])  # IPv4 zuerst: nicht jeder Rechner hat IPv6
    return httpx.Request(
        anfrage.method, anfrage.url.copy_with(host=ziel), headers=anfrage.headers, stream=anfrage.stream,
        extensions={**anfrage.extensions, "sni_hostname": name},
    )


class _Weg(httpx.HTTPTransport):
    def handle_request(self, request: httpx.Request) -> httpx.Response:
        return super().handle_request(_gezielt(request))


class _WegAsync(httpx.AsyncHTTPTransport):
    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        return await super().handle_async_request(await asyncio.to_thread(_gezielt, request))


def kunde(timeout: float = 15) -> httpx.Client:
    return httpx.Client(timeout=timeout, follow_redirects=True, headers=_KOPF, transport=_Weg(limits=_EINZELN), trust_env=False)


def kunde_async(timeout: float = 15) -> httpx.AsyncClient:
    return httpx.AsyncClient(timeout=timeout, follow_redirects=True, headers=_KOPF, transport=_WegAsync(limits=_EINZELN), trust_env=False)
