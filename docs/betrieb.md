# Betrieb

Alles, was du brauchst, um ein Rezeptbuch für deinen Freundeskreis zu betreiben. Vorwissen: Du kannst dich auf einem Server anmelden und Befehle eintippen.

## Was du brauchst

- Einen Rechner mit Linux, der immer läuft: ein kleiner Mietserver, ein NAS mit Docker oder ein Rechner zu Hause. Im Leerlauf braucht das Buch rund 120 MB Arbeitsspeicher, dazu etwa 1 GB Platte und Platz für eure Fotos. Das Bauen beim ersten Start braucht vorübergehend mehr.
- [Docker](https://docs.docker.com/engine/install/) ab Version 25 mit dem Zusatz Compose
- Eine Adresse, etwa `rezepte.example.org`, die auf den Rechner zeigt (A- oder AAAA-Eintrag beim Domain-Anbieter)
- Offene Ports 80 und 443. Das Zertifikat für HTTPS holt und erneuert das Buch selbst.

## Einrichten

```bash
git clone https://github.com/cmarkus42-rgb/rezeptbuch.git
cd rezeptbuch
cp .env.beispiel .env
nano .env                       # SEITE_URL=https://rezepte.example.org
./buch start                    # baut beim ersten Mal, danach dauert es Sekunden
./buch konto anlegen anna       # dein Konto; das Passwort steht in der Ausgabe
./buch warenkunde               # Warenkunde zu 68 Zutaten
./buch kochschule laden         # 109 Techniken und 100 Grundrezepte
./buch beispiele laden          # wer mag: acht Rezepte und ein Menü
```

Öffne die Adresse, melde dich an und ändere unter „Ich“ das Passwort. Dort lädst du auch ein: Jeder Link gilt für ein Konto und sieben Tage. Eine Mailadresse braucht niemand.

**Erst ausprobieren?** Mit `SEITE_URL=http://localhost` läuft alles auf dem eigenen Rechner. Diktat und Installieren als App brauchen im Browser HTTPS oder `localhost`.

## Alltag

| Befehl | Wirkung |
|---|---|
| `./buch stand` | Läuft alles? |
| `./buch protokoll datenbank` | Mitlesen; statt `datenbank` auch `seite`, `lesen`, `tor` |
| `./buch konto passwort ben` | Neues Passwort, wenn Ben seins vergessen hat |
| `./buch konto einladen ben` | Ben darf ab jetzt selbst einladen |
| `./buch konto liste` | Alle Konten |
| `./buch stopp` und `./buch start` | Anhalten und starten, etwa nach Änderungen in `.env` |

Wünsche und Fehlermeldungen aus dem Kreis stehen im Buch unter „Ich“, „Wünsche und Fehler“. Lesen kann sie das erste Konto.

## Sicherung

Jede Nacht um 3:30 Uhr (Weltzeit) entsteht eine Sicherung mit Datenbank und Fotos; die letzten 14 bleiben. Zeit und Anzahl stehen in `.env`. Diese Sicherungen liegen im Datenbereich des Buchs, also **auf demselben Rechner**. Gegen eine kaputte Platte hilft nur eine Kopie woanders:

```bash
./buch sicherung                # legt sicherungen/rezeptbuch-….zip an
```

Hol die Datei regelmäßig ab, zum Beispiel jede Woche per Cron auf dem Server und mit `rsync` von zu Hause. Sie ist nicht verschlüsselt und enthält auch private Notizen. In `sicherungen/` räumt niemand auf: Lösche Altes selbst.

Zurückspielen:

```bash
./buch zurueckspielen sicherungen/rezeptbuch-20270101-033000.zip
```

Der Befehl prüft die Datei, fragt nach und sichert den jetzigen Stand, bevor er ihn ersetzt. Auf einem neuen Rechner: einrichten, `./buch start`, dann zurückspielen. Konten und Passwörter sind in der Sicherung enthalten, die Datei `.env` nicht. Heb sie getrennt auf.

## Aktualisieren

```bash
./buch aktualisieren
```

Sichert, holt die neue Fassung, baut neu und startet. Änderungen an der Datenbank laufen von selbst. Neue Inhalte lädst du danach mit `./buch kochschule laden` und `./buch warenkunde`. Grundrezepte, die ihr geändert oder in den Papierkorb gelegt habt, bleiben dabei, wie sie sind. `./buch kochschule entfernen` nimmt alle mitgelieferten wieder heraus, auch geänderte. Was neu ist, steht in [CHANGELOG.md](../CHANGELOG.md). Zurück geht es mit der Sicherung und der alten Fassung: `git checkout <fassung>`, `docker compose up -d --build`, dann zurückspielen.

## Hinter einem eigenen Proxy

Läuft auf dem Rechner schon ein Webserver, übernimmt er HTTPS. In `.env`:

```ini
SEITE_URL=https://rezepte.example.org
CADDY_ADRESSE=:80
HTTP_PORT=127.0.0.1:8080
HTTPS_PORT=127.0.0.1:8443
PROXY_NETZ=private_ranges
```

Dann leitet der Proxy die Adresse an `127.0.0.1:8080` weiter. Beispiel für Caddy:

```
rezepte.example.org {
	reverse_proxy 127.0.0.1:8080
}
```

Beispiel für nginx, im `server`-Block:

```nginx
client_max_body_size 90m;
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_read_timeout 400s;
    proxy_buffering off;
}
```

`PROXY_NETZ` sagt dem Buch, dass es die Adresse der Besucher vom Proxy übernehmen darf. Setze es nur, wenn wirklich ein Proxy davorsteht und der Port von außen zu ist: Sonst könnte jeder eine Adresse vortäuschen und die Bremse gegen Passwortraten umgehen.

## Wenn etwas klemmt

- **Kein Zertifikat, Browser warnt:** Zeigt die Adresse auf diesen Rechner (`dig +short rezepte.example.org`)? Sind 80 und 443 offen? `./buch protokoll tor` nennt den Grund.
- **„Zu viele Versuche“ beim Anmelden:** Nach zehn Versuchen je Minute ist kurz Pause. Betrifft es alle zugleich, fehlt hinter einem Proxy `PROXY_NETZ`.
- **Port schon belegt:** Es läuft ein anderer Webserver. Siehe „Hinter einem eigenen Proxy“.
- **KI antwortet nicht:** `./buch protokoll lesen`, dann [ki.md](ki.md).

## Aufhören

`./buch stopp` hält an, die Daten bleiben. `docker compose down -v` löscht **alles**, auch die nächtlichen Sicherungen. Vorher: unter „Neues Rezept“, „Was kann ich hier hineingeben?“ alle Rezepte herunterladen, lesbar für andere Rezept-Apps, oder `./buch sicherung`.
