"""Abnahme des fertigen Pakets mit Docker: startet es frisch unter http://localhost:8480, benutzt es und wirft es weg.

    python3 tests/paket.py

Ein laufendes Rezeptbuch bleibt unberührt (eigener Projektname, eigene Einstellungen).
KI und Spracherkennung spielt eine Attrappe in diesem Skript; echte Modelle prüft es nicht.
"""
import base64, http.server, json, os, re, shutil, subprocess, sys, tempfile, threading, time, urllib.error, urllib.request
from pathlib import Path

WURZEL = Path(__file__).resolve().parent.parent
PORT, KI_PORT = 8480, 8481
SEITE = f"http://localhost:{PORT}"
ARBEIT = Path(tempfile.mkdtemp(prefix="rezeptbuch-abnahme-"))
UMGEBUNG = {**os.environ, "COMPOSE_PROJECT_NAME": "rezeptbuch-abnahme"}
GRUND = {"SEITE_URL": SEITE, "CADDY_ADRESSE": ":80", "HTTP_PORT": f"127.0.0.1:{PORT}", "HTTPS_PORT": "127.0.0.1:8482"}
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")
fehler = 0


def soll(name, ist, wert):
    global fehler
    gut = ist == wert
    fehler += not gut
    print("ok    " if gut else "FEHLER", name, "" if gut else f"\n         ist  {ist!r}\n         soll {wert!r}", flush=True)


def buch(*args, ein=""):
    r = subprocess.run(["./buch", *args], cwd=ARBEIT, env=UMGEBUNG, input=ein, capture_output=True, text=True, timeout=600)
    return r.returncode, r.stdout + r.stderr


def einstellen(**mehr):
    (ARBEIT / ".env").write_text("".join(f"{k}={v}\n" for k, v in {**GRUND, **mehr}.items()))
    r = buch("start")
    if r[0]:
        sys.exit("Das Paket startet nicht:\n" + r[1])


def ruf(art, weg, daten=None, token="", kopf=None, roh=False):
    koerper = daten if isinstance(daten, bytes) else None if daten is None else json.dumps(daten).encode()
    k = {"Content-Type": "application/json", **({"Authorization": token} if token else {}), **(kopf or {})}
    try:
        with urllib.request.urlopen(urllib.request.Request(SEITE + weg, method=art, data=koerper, headers=k), timeout=60) as r:
            status, inhalt = r.status, r.read()
    except urllib.error.HTTPError as e:
        status, inhalt = e.code, e.read()
    if roh:
        return status, inhalt
    try:
        return status, json.loads(inhalt)
    except ValueError:
        return status, inhalt.decode(errors="replace")


def formular(felder):
    grenze = "abnahme"
    teile = b"".join(f'--{grenze}\r\nContent-Disposition: form-data; name="{n}"'.encode() + (f'; filename="{d[0]}"\r\nContent-Type: {d[1]}'.encode() if isinstance(d, tuple) else b"")
                     + b"\r\n\r\n" + (d[2] if isinstance(d, tuple) else d.encode()) + b"\r\n" for n, d in felder.items())
    return teile + f"--{grenze}--\r\n".encode(), {"Content-Type": f"multipart/form-data; boundary={grenze}"}


def anmelden(name, passwort):
    return ruf("POST", "/api/collections/users/auth-with-password", {"identity": name, "password": passwort})


class Attrappe(http.server.BaseHTTPRequestHandler):
    """Antwortet wie ein Dienst mit OpenAI-Schnittstelle."""
    gesehen = []

    def do_POST(self):
        self.rfile.read(int(self.headers["Content-Length"]))
        Attrappe.gesehen.append((self.path, self.headers.get("Authorization")))
        if self.path.endswith("/audio/transcriptions"):
            d = {"text": "Zwiebeln hacken"}
        else:
            rezept = {"titel": "Zwiebelkuchen vom Zettel", "portionen": 4, "zutaten": [{"menge": 1, "einheit": "kg", "zutat": "Zwiebeln", "rohtext": "1 kg Zwiebeln"}],
                      "schritte": ["Die Zwiebeln in Ringe schneiden und backen."], "tags": ["ofen"], "text": "Zwiebeln hacken", "sprache": "de"}
            d = {"choices": [{"message": {"content": json.dumps(rezept)}}]}
        b = json.dumps(d).encode()
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)

    def log_message(self, *a):
        pass


def pruefe():
    # --- frisch gestartet, ohne KI, nur für den Kreis -----------------------------------------
    einstellen()
    aus = buch("konto", "anlegen", "Anna")[1]
    passwort = re.search(r"Passwort\s+(\S+)", aus)
    soll("Erstes Konto zeigt sein Passwort", bool(passwort), True)
    s, anna = anmelden("anna", passwort[1])
    soll("Erstes Konto meldet sich an", s, 200)
    A = anna["token"]
    soll("Beispiele und Warenkunde", ("8 Beispielrezepte" in buch("beispiele", "laden")[1], "68 Zutaten" in buch("warenkunde")[1]), (True, True))
    soll("Kochschule laden", "109 Techniken, 100 neue" in buch("kochschule", "laden")[1], True)

    rezepte = "/api/collections/recipes/records"
    soll("Ohne Konto keine Daten", [ruf("GET", w)[0] for w in (rezepte, "/api/collections/menues/records", "/api/collections/symbole/records", "/sammlung.json", "/rezeptbuch.json")], [401] * 5)
    tuer = ruf("GET", "/rezept/beispielr000000")[1]
    soll("Ohne Konto nur die Tür", ("Linsen" in tuer, "location.replace('/ich" in tuer), (False, True))
    soll("Erfundene Anmeldung", ruf("GET", "/", token="erfunden")[0], 401)
    soll("Mit Konto die Seite", "Linsen" in ruf("GET", "/rezept/beispielr000000", token=A)[1], True)
    soll("Mit Konto die Sammlung", ruf("GET", "/sammlung.json", token=A)[0], 200)
    soll("Mit Konto der Export", len(json.loads(ruf("GET", "/rezeptbuch.json", token=A, roh=True)[1])) > 0, True)
    soll("Menü zeigt seine Gänge", "Apfelstreusel" in ruf("GET", "/menue/beispielm000000", token=A)[1], True)
    soll("Keine Suchmaschinen", "Disallow: /\n" in ruf("GET", "/robots.txt")[1], True)

    zu = ["/_/", "/api/ki/ausweis", "/api/settings", "/api/collections", "/api/collections/_superusers/records", "/api/logs", "/api/backups", "/ext/docs", "/ext/openapi.json",
          "/api/%6bi/ausweis", "/API/KI/ausweis", "/%5f/", "/api/x/../ki/ausweis", "/ext/api/health"]
    soll("Verwaltung ist von außen zu", {w: ruf("GET", w)[0] for w in zu}, {w: 404 for w in zu})
    soll("Interner Weg mit gefälschtem Kopf", ruf("POST", "/api/ki//ausweis", {"zugang": "x"}, kopf={"X-Forwarded-For": ""})[0] in (307, 404), True)
    soll("Verwalter kann sich von außen nicht anmelden", ruf("POST", "/api/collections/_superusers/auth-with-password", {"identity": "a", "password": "b"})[0], 404)

    p = {"identity": "a", "password": "b"}
    wege = [f"/api/collections/{k}/auth-with-password" for k in ("pbc_3142635823", "PBC_3142635823", "%70bc_3142635823", "_pb_users_auth_", "USERS")]
    soll("Auch nicht über die Kennung der Sammlung", [ruf("POST", w, p)[0] for w in wege], [404] * len(wege))
    # mit echtem Verwalterkonto: innen gibt es ein Token, von außen gilt es nicht
    db = ["docker", "compose", "exec", "-T", "datenbank"]
    subprocess.run([*db, "buch-db", "superuser", "upsert", "probe@example.org", "probe-1234567"], cwd=ARBEIT, env=UMGEBUNG, check=True, capture_output=True)
    innen = subprocess.run([*db, "wget", "-qO-", "--header=Content-Type: application/json", '--post-data={"identity":"probe@example.org","password":"probe-1234567"}',
                            "http://127.0.0.1:8090/api/collections/_superusers/auth-with-password"], cwd=ARBEIT, env=UMGEBUNG, capture_output=True, text=True).stdout
    T = json.loads(innen)["token"]
    soll("Verwalter-Token gilt von außen nicht", [ruf("GET", w, token=T)[0] for w in (rezepte, "/api/collections/meldungen/records", "/api/collections/users/records")], [404] * 3)

    # --- einladen, mitmachen ------------------------------------------------------------------
    s, link = ruf("POST", "/api/collections/einladungen/records", {"von": anna["record"]["id"], "name": "Anna", "ablauf": time.strftime("%Y-%m-%d 00:00:00.000Z", time.gmtime(time.time() + 7 * 86400))}, A)
    soll("Einladung", s, 200)
    neu = {"benutzername": "ben", "name": "Ben", "password": "zwiebel-1234", "passwordConfirm": "zwiebel-1234"}
    soll("Konto ohne Einladung", ruf("POST", "/api/collections/users/records", neu)[0], 400)
    soll("Konto mit Einladung", ruf("POST", "/api/collections/users/records", {**neu, "einladung": link["id"]})[0], 200)
    soll("Einladung gilt einmal", ruf("POST", "/api/collections/users/records", {**neu, "benutzername": "carl", "einladung": link["id"]})[0], 400)
    ben = anmelden("ben", "zwiebel-1234")[1]
    B = ben["token"]
    soll("Eingeladene laden erst ein, wenn sie dürfen", ruf("POST", "/api/collections/einladungen/records", {"von": ben["record"]["id"], "ablauf": link["ablauf"]}, B)[0] in (400, 403), True)

    s, r = ruf("POST", rezepte, {"titel": "Bens Brot", "zutaten": [{"zutat": "Mehl", "menge": 500, "einheit": "g", "rohtext": "500 g Mehl"}], "schritte": ["Backen."], "tags": [], "quell_typ": "manual"}, B)
    soll("Rezept anlegen", s, 200)
    k, h = formular({"bild": ("brot.png", "image/png", PNG)})
    s, r = ruf("PATCH", f"{rezepte}/{r['id']}", k, B, h)
    soll("Foto anhängen", s, 200)
    foto = f"/api/files/recipes/{r['id']}/{r['bild']}"
    soll("Foto kommt zurück", ruf("GET", foto, roh=True)[1], PNG)

    # --- ohne KI ------------------------------------------------------------------------------
    soll("Ohne KI angeboten", ruf("GET", "/ext/api/koennen"), (200, {"ki": False, "diktat": False}))
    k, h = formular({"text": "Zwiebeln schneiden und anbraten"})
    s, d = ruf("POST", "/ext/api/entwurf", k, B, h)
    soll("Ohne KI sagt es, warum", (s, "keine eingerichtet" in str(d)), (422, True))
    soll("Der Dienst will eine Anmeldung", ruf("POST", "/ext/api/entwurf", k, "", h)[0], 401)
    s, d = ruf("POST", "/ext/api/bausteine", {"rezept": "beispielr000003"}, B)
    soll("Beispielmenü hat auch ohne KI einen Ablaufplan", (s, len(d.get("teile", []))), (200, 4))
    soll("Eigenes Rezept ohne KI: ehrliche Absage", ruf("POST", "/ext/api/bausteine", {"rezept": r["id"]}, B)[0], 501)
    k, h = formular({"url": "http://datenbank:8090/api/health"})
    s, d = ruf("POST", "/ext/api/entwurf", k, B, h)
    soll("Interne Adressen liest er nicht", (s, "healthy" in str(d)), (422, False))

    # --- Sicherung und Rückspielen ------------------------------------------------------------
    s, aus = buch("sicherung")
    datei = re.search(r"sicherungen/\S+\.zip", aus)
    soll("Sicherung", (s, bool(datei)), (0, True))
    ruf("PATCH", f"{rezepte}/{r['id']}", {"titel": "Verdorben"}, B)
    soll("Kaputte Datei ändert nichts", (buch("zurueckspielen", "buch")[0], ruf("GET", f"{rezepte}/{r['id']}", token=B)[1].get("titel")), (1, "Verdorben"))
    soll("Nein heißt nein", (buch("zurueckspielen", datei[0], ein="n\n")[0], ruf("GET", f"{rezepte}/{r['id']}", token=B)[1].get("titel")), (1, "Verdorben"))
    s, aus = buch("zurueckspielen", datei[0], ein="j\n")
    soll("Zurückspielen", (s, "" if s == 0 else aus[-600:]), (0, ""))
    soll("Rezept, Foto und Anmeldung sind wieder da", (ruf("GET", f"{rezepte}/{r['id']}", token=B)[1].get("titel"), ruf("GET", foto, roh=True)[1] == PNG), ("Bens Brot", True))
    soll("Der verworfene Stand liegt noch als Sicherung da", len(list((ARBEIT / "sicherungen").glob("*.zip"))), 2)

    # --- vergessenes Passwort, Bremse ---------------------------------------------------------
    p = re.search(r"„ben“: (\S+)", buch("konto", "passwort", "ben")[1])
    soll("Neues Passwort", (anmelden("ben", "zwiebel-1234")[0], anmelden("ben", p[1])[0]), (400, 200))
    soll("Neues Passwort beendet alte Anmeldungen", ruf("GET", rezepte, token=B)[0], 401)
    B = anmelden("ben", p[1])[1]["token"]
    versuche = [ruf("POST", "/api/collections/users/auth-with-password", {"identity": "ben", "password": str(i)}, kopf={"X-Forwarded-For": f"203.0.113.{i}"})[0] for i in range(14)]
    soll("Passwortraten wird gebremst, auch mit erfundener Absenderadresse", 429 in versuche, True)

    # --- mit KI und Spracherkennung, offen für alle -------------------------------------------
    ki = f"http://host.docker.internal:{KI_PORT}/v1"
    einstellen(LLM_URL=ki, LLM_MODEL="attrappe", LLM_TOKEN="geheim", SPRACHE_URL=ki, SPRACHE_TOKEN="geheim", LESEN="offen")
    soll("Mit KI angeboten", ruf("GET", "/ext/api/koennen"), (200, {"ki": True, "diktat": True}))
    k, h = formular({"text": "Zwiebelkuchen: 1 kg Zwiebeln in Ringe schneiden, dann backen. Für 4."})
    s, d = ruf("POST", "/ext/api/entwurf", k, B, h)
    soll("Freier Text wird ein Entwurf", (s, d["rezepte"][0]["titel"] if s == 200 else d), (200, "Zwiebelkuchen vom Zettel"))
    k, h = formular({"dateien": ("zettel.png", "image/png", (WURZEL / "ui/public/symbol-192.png").read_bytes())})
    s, d = ruf("POST", "/ext/api/entwurf", k, B, h)
    soll("Foto geht an die KI und wird ein Entwurf", (s, d["rezepte"][0]["titel"] if s == 200 else d), (200, "Zwiebelkuchen vom Zettel"))
    k, h = formular({"ton": ("diktat.webm", "audio/webm", b"ton")})
    soll("Diktat", ruf("POST", "/ext/api/diktat", k, B, h)[0], 200)
    soll("Schlüssel geht mit", {x[1] for x in Attrappe.gesehen}, {"Bearer geheim"})
    grund = f"{rezepte}?filter=(kapitel!='')&perPage=1"
    eins = ruf("GET", grund, token=B)[1]["items"][0]
    ruf("PATCH", f"{rezepte}/{eins['id']}", {"titel": "Unsere Fassung"}, token=B)
    soll("Kochschule noch einmal laden lässt Geändertes stehen", (" 0 neue" in buch("kochschule", "laden")[1], ruf("GET", f"{rezepte}/{eins['id']}", token=B)[1]["titel"]), (True, "Unsere Fassung"))
    soll("Kochschule: Seite und Techniken", ("Grundrezepte" in ruf("GET", "/kochschule")[1], ruf("GET", "/api/collections/recherchen/records?filter=(art='technik')&perPage=1", token=B)[1]["totalItems"]), (True, 109))
    soll("Kochschule entfernen", ("100 Grundrezepte" in buch("kochschule", "entfernen")[1], ruf("GET", grund, token=B)[1]["totalItems"]), (True, 0))
    soll("Offen: lesen ohne Konto", ("Linsen" in ruf("GET", "/rezept/beispielr000000")[1], ruf("GET", rezepte)[0]), (True, 200))
    soll("Offen: schreiben nur mit Konto", ruf("POST", rezepte, {"titel": "x", "quell_typ": "manual"})[0], 400)
    soll("Beispiele wieder weg, Eigenes bleibt", ("8 Beispielrezepte" in buch("beispiele", "entfernen")[1], [x["titel"] for x in ruf("GET", rezepte)[1]["items"]]), (True, ["Bens Brot"]))

    # --- neu starten --------------------------------------------------------------------------
    buch("stopp")
    einstellen()
    soll("Nach dem Neustart ist alles noch da", ruf("GET", f"{rezepte}/{r['id']}", token=B)[1].get("titel"), "Bens Brot")


if __name__ == "__main__":
    for n in ("ui", "ext", "store", "docker"):
        shutil.copytree(WURZEL / n, ARBEIT / n, ignore=shutil.ignore_patterns("node_modules", "dist", ".astro", ".venv", "__pycache__", "pb_data", "pocketbase"))
    for n in ("buch", "docker-compose.yml", ".dockerignore"):
        shutil.copy(WURZEL / n, ARBEIT / n)
    server = http.server.ThreadingHTTPServer(("0.0.0.0", KI_PORT), Attrappe)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        pruefe()
    finally:
        if fehler or sys.exc_info()[0]:
            print(subprocess.run(["docker", "compose", "logs", "--tail", "25"], cwd=ARBEIT, env=UMGEBUNG, capture_output=True, text=True).stdout[-6000:])
        subprocess.run(["docker", "compose", "down", "-v", "--rmi", "local"], cwd=ARBEIT, env=UMGEBUNG, capture_output=True)
        shutil.rmtree(ARBEIT, ignore_errors=True)
    print(f"\n{fehler} Fehler" if fehler else "\nAlles bestanden.")
    sys.exit(bool(fehler))
