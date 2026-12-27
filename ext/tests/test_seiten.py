"""Tests für das Lesen fremder Seiten: Belege, Größe, Zeit und Kodierungen."""

import asyncio
import gzip
import time

import httpx
import pytest

from app.services import seiten as r

ABSATZ = "Die Pommes kommen erst ganz zum Schluss in den Wok, und nur für 30 Sekunden, damit sie knusprig bleiben."


@pytest.mark.parametrize("zitat,gilt", [
    ("die pommes kommen erst ganz zum Schluss in den Wok", True),
    ("Die Pommes kommen erst ganz zum Schluss … damit sie knusprig bleiben", True),
    ("damit sie knusprig bleiben … Die Pommes kommen erst ganz zum Schluss", False),  # falsche Reihenfolge
    ("Die Pommes kommen gleich am Anfang in den Wok dazu", False),
    ("nur für 30 Sekunden", False),  # zu kurz für einen Beleg
])
def test_zitat_muss_woertlich_dastehen(zitat, gilt):
    assert r.belegt(zitat, ABSATZ) is gilt


def test_seitentext_ohne_menue_und_skripte():
    titel, absaetze = r.seitentext(f"<title>Wok</title><nav><p>{'Menü ' * 30}</p></nav><script>x</script><h2>Pommes</h2><ul><li><p>{ABSATZ}</p></li></ul>".encode())
    assert titel == "Wok" and absaetze == [f"Pommes: {ABSATZ}"]


class _Tropfen(httpx.AsyncByteStream):
    """Eine Seite, die ewig in winzigen Stücken kommt."""

    def __init__(self, stueck=b"<p>a", kopf=b""):
        self.stueck, self.kopf, self.gelesen, self.zu = stueck, kopf, 0, False

    async def __aiter__(self):
        if self.kopf:
            yield self.kopf
        while True:
            self.gelesen += 1
            await asyncio.sleep(0.005)
            yield self.stueck

    async def aclose(self):
        self.zu = True


class _Strom(httpx.AsyncByteStream):
    def __init__(self, *stuecke):
        self.stuecke = stuecke

    async def __aiter__(self):
        for s in self.stuecke:
            yield s


HTML = {"content-type": "text/html"}
SEITE = f"<title>T</title><p>{ABSATZ}</p>".encode()


def _netz(monkeypatch, antworte):
    monkeypatch.setattr(r.netz, "kunde_async", lambda *_: httpx.AsyncClient(transport=httpx.MockTransport(antworte), follow_redirects=True))


@pytest.mark.parametrize("kopf,strom", [
    ({}, _Tropfen()),
    ({"content-encoding": "gzip"}, _Tropfen(b"\x00\x00\x00\xff\xff", gzip.compress(b"")[:10])),  # leere Blöcke: beim Entpacken kommt nichts heraus
])
def test_zeitlimit_schliesst_troepfelnde_seiten(monkeypatch, kopf, strom):
    monkeypatch.setattr(r, "SEITE_BIS", 0.1)
    _netz(monkeypatch, lambda a: httpx.Response(200, headers=HTML | kopf, stream=strom))
    assert asyncio.run(asyncio.wait_for(r._hole("https://a.example/"), 2)) is None
    assert strom.gelesen > 1 and strom.zu


def test_zeitlimit_gilt_schon_fuer_die_kopfzeilen(monkeypatch):
    """Echte Verbindung zu einem Rechner, der seine Kopfzeilen nur tröpfelt: Sie muss danach geschlossen sein."""
    monkeypatch.setattr(r, "SEITE_BIS", 0.3)
    monkeypatch.setattr(r, "urlsplit", lambda u: type("U", (), {"scheme": "https", "hostname": "a"}))
    monkeypatch.setattr(r.netz, "kunde_async", lambda *_: httpx.AsyncClient(timeout=6, trust_env=False))

    async def lauf():
        getrennt = asyncio.Event()

        async def antworte(leser, schreiber):
            try:
                schreiber.write(b"HTTP/1.1 200 OK\r\n")
                while True:
                    schreiber.write(b"X: y\r\n")
                    await schreiber.drain()
                    await asyncio.sleep(0.02)
            except ConnectionError:
                getrennt.set()
        async with await asyncio.start_server(antworte, "127.0.0.1", 0) as server:
            assert await r._hole(f"http://127.0.0.1:{server.sockets[0].getsockname()[1]}/") is None
            await asyncio.wait_for(getrennt.wait(), 2)
    asyncio.run(lauf())


def test_weiterleitung_ohne_ihren_inhalt_zu_lesen(monkeypatch):
    strom = _Tropfen()
    ziele = {"/alt": "/neu", "/kreis": "/kreis", "/http": "http://a.example/neu"}

    def antworte(a):
        if ziel := ziele.get(a.url.path):
            return httpx.Response(302, headers={"location": ziel}, stream=strom)
        return httpx.Response(200, headers=HTML, stream=_Strom(SEITE))
    _netz(monkeypatch, antworte)
    assert asyncio.run(r._hole("https://a.example/alt")) == ("T", [ABSATZ])
    assert asyncio.run(r._hole("https://a.example/kreis")) is None and asyncio.run(r._hole("https://a.example/http")) is None
    assert strom.gelesen == 0


@pytest.mark.parametrize("kopf,stuecke,erwartet", [
    ({}, [SEITE], ("T", [ABSATZ])),
    ({"content-encoding": "gzip"}, [gzip.compress(SEITE)], ("T", [ABSATZ])),
    ({"content-encoding": "gzip"}, [gzip.compress(b"x" * 50_000_000)], None),  # entpackt zu groß
    ({"content-encoding": "gzip"}, [b"kein gzip"], None),
    ({"content-encoding": "br"}, [b"egal"], None),
    ({"content-type": "application/pdf"}, [SEITE], None),
    ({}, [b"x" * 1_000_000] * 5, None),
])
def test_gepackte_und_grosse_seiten(monkeypatch, kopf, stuecke, erwartet):
    _netz(monkeypatch, lambda a: httpx.Response(200, headers=HTML | kopf, stream=_Strom(*stuecke)))
    assert asyncio.run(r._hole("https://a.example/")) == erwartet


def test_weiterleitung_ohne_ziel_kostet_nur_diese_seite(monkeypatch):
    _netz(monkeypatch, lambda a: httpx.Response(302, headers=HTML, stream=_Strom(SEITE)))
    assert asyncio.run(r._hole("https://a.example/")) is None


def test_unerwarteter_fehler_kostet_nur_diese_seite(monkeypatch):
    _netz(monkeypatch, lambda a: httpx.Response(200, headers=HTML, stream=_Strom(SEITE)))
    monkeypatch.setattr(r, "seitentext", lambda *_: {}["fehlt"])
    assert asyncio.run(r._hole("https://a.example/")) is None


@pytest.mark.parametrize("art,html", [("text/html; charset=iso-8859-1", "<p>Brühe</p>".encode("latin-1")), ("text/html", '<meta charset="windows-1252"><p>Brühe</p>'.encode("cp1252")), ("text/html", "<p>Brühe</p>".encode()), ("text/html; charset=punycode", "<p>Brühe</p>".encode("latin-1")), ("text/html", "\ufeff<p>Brühe</p>".encode("utf-16-le"))])
def test_umlaute_in_jeder_kodierung(art, html):
    assert r.seitentext(html, art)[1] == ["Brühe"]


@pytest.mark.parametrize("stueck", [b"<table><tr><td>", b"<li>", b"<p>a</p>", b"<span>", b"<ul><li>a", b"<svg><p>", b"</p>", b"<p>"+b"&amp;"*50, b"<h1><h2>", b"<!--", b"<a <b"])
def test_boeswillig_gebaute_seiten_bleiben_schnell(stueck):
    beginn = time.process_time()
    r.seitentext(stueck * (r.MAX_BYTES // len(stueck)))
    assert time.process_time() - beginn < 3


@pytest.mark.parametrize("name", ["punycode", "idna", "unicode_escape", "utf-7", "rot13", "zlib", "gibtsnicht"])
def test_seite_waehlt_keine_teure_kodierung(name):
    for art, vorne in ((f"text/html; charset={name}", b""), ("text/html", f'<meta charset="{name}">'.encode())):
        beginn = time.process_time()
        r.seitentext(vorne + b"<p>" + b"\xe4a-" * 900_000, art)
        assert time.process_time() - beginn < 3


def test_titel_in_lauter_stuecken_bleibt_schnell_und_kurz():
    beginn = time.process_time()
    titel, _ = r.seitentext(b"<title>" + b"a&amp;" * 500_000)
    assert time.process_time() - beginn < 3 and len(titel) < 20_000


def test_auslesen_hoert_von_selbst_auf(monkeypatch):
    uhr = iter(range(10_000))
    monkeypatch.setattr(r.time, "monotonic", lambda: next(uhr))
    assert len(r.seitentext(f"<p>{ABSATZ}</p>".encode() * 20_000)[1]) < 1000
