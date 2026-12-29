# Rezeptbuch

Ein Kochbuch, das ein Freundeskreis gemeinsam führt, auf dem eigenen Server. Alle tragen ein, alle kochen daraus, und ein Abend mit vier Gängen bekommt einen Zeitplan.

![Ablaufplan für ein Menü: alle Schritte von Suppe, Hauptgang, Beilage und Dessert auf einer Zeitachse, mit gezeichneten Zutaten und ihren Mengen](docs/bilder/ablauf.png)

English: [README.md](README.md)

## So ist es

**Bilder statt Tabellen.** Jedes Rezept ist eine farbige Seite mit gezeichneten Zutaten: über dreihundert Zeichnungen, dazu eigene Fotos, wo es welche gibt. Gemacht ist es für das Tablet auf dem Ständer in der Küche: große Schrift, wenig Worte, ein Schritt nach dem anderen.

| Sammlung | Rezept |
|---|---|
| ![Sammlung: farbige Karten mit gezeichneten Zutaten](docs/bilder/sammlung.png) | ![Rezept: links das Titelbild, rechts die Zutaten mit Mengen](docs/bilder/rezept.png) |

| Kochschule | Eine Technik erklärt sich |
|---|---|
| ![Kochschule: Karten der Grundrezepte, nach Kapiteln](docs/bilder/kochschule.png) | ![Fenster, das das Ablöschen erklärt, mit Quellen](docs/bilder/technik.png) |

| Kochen, Schritt für Schritt | Dunkel |
|---|---|
| ![Ein Schritt auf dem ganzen Bildschirm, mit den Zutaten, die er braucht](docs/bilder/kochen.png) | ![Dieselbe Rezeptansicht in dunklen Farben](docs/bilder/rezept-dunkel.png) |

- **Eintragen** per Link, aus Sicherungen von Paprika, Mealie, Tandoor und Nextcloud Kochbuch oder von Hand. Mit einer KI auch aus Fotos von Kochbuchseiten und handgeschriebenen Karten, aus Videos, freiem Text und per Diktat. Gespeichert wird erst, wenn du alles durchgesehen hast.
- **Menüs mit Ablaufplan.** Die Schritte aller Gerichte auf einer Zeitachse, auf Wunsch über mehrere Tage. Jeder Schritt nennt sein Gericht, was hineingeht und was herauskommt.
- **Kochen**: Zutaten mit Menge direkt im Schritt, Mengen für jede Personenzahl, Uhren, Vorlesen.
- **Einkaufszettel und Wochenplan** für jeden selbst, Notizen privat oder geteilt.
- **Kochschule** mit 109 Techniken und 100 Grundrezepten, vom Fond bis zum Kimchi. Tippst du im Rezept auf „ablöschen“, erklärt sich die Technik. Zu jeder Aussage gehört ein Link zur Quelle.
- **Warenkunde** zu 68 Zutaten mit Quellen, dazu geschätzte Nährwerte.
- **Gemeinsam ohne Sorge**: Fassungen jedes Rezepts, Papierkorb, Schutz vor gegenseitigem Überschreiben.
- **Die eigene KI** lässt sich verbinden (MCP): Sie sucht, plant und füllt den Einkaufszettel. Sie legt an, ändern und löschen kann sie nichts.
- **Konten per Einladungslink**, mit Benutzername und Passwort. Keine Mailadresse, keine Cookies, kein Tracking, nichts von fremden Servern.

Die Bilder zeigen die mitgelieferten Beispielrezepte. `werkzeuge/bildschirmfotos.mjs` macht sie neu.

## Betreiben

Du brauchst einen Linux-Rechner mit Docker ab Version 25 und eine Adresse, die auf ihn zeigt.

```bash
git clone https://github.com/cmarkus42-rgb/rezeptbuch.git
cd rezeptbuch
cp .env.beispiel .env           # deine Adresse als SEITE_URL eintragen
./buch start                    # baut beim ersten Mal
./buch konto anlegen anna       # dein Konto; zeigt das Passwort
./buch kochschule laden         # Techniken und Grundrezepte
./buch beispiele laden          # acht Rezepte und ein Menü zum Ausprobieren
```

Das Zertifikat für HTTPS kommt von selbst. Zum Ausprobieren auf dem eigenen Rechner genügt `SEITE_URL=http://localhost`.

Es laufen vier Container mit zusammen rund 120 MB Arbeitsspeicher im Leerlauf: Caddy als Tor, die Webseite (Astro, Svelte), die Datenbank (PocketBase) und der Dienst, der Rezepte liest (FastAPI). Jede Nacht entsteht eine Sicherung, ein Befehl spielt sie zurück. Alles Weitere steht im Handbuch: [Betrieb](docs/betrieb.md), [KI](docs/ki.md), [Recht](docs/recht.md).

### Mit oder ohne KI

Es geht ohne. Rezeptseiten, die ihr Rezept maschinenlesbar mitliefern, und das tun die meisten, liest das Buch ohne KI. Trägst du einen Dienst mit OpenAI-Schnittstelle oder ein eigenes Ollama ein, liest es auch Fotos und freien Text, übersetzt ins Deutsche und rechnet Ablaufpläne. Was sie braucht, zeigt die [Tabelle](docs/ki.md).

### Wer darf lesen?

Ab Werk nur, wer ein Konto hat (`LESEN=konto`). Übernommene Texte und Fotos sind oft geschützt, ein geschlossenes Buch ist deshalb die sichere Wahl. `LESEN=offen` öffnet es zum Lesen.

## Auf dem Laufenden bleiben

GitHub schickt dir neue Versionen per Mail: „Watch“, „Custom“, „Releases“. Ohne Konto geht es per Feed, die Adresse steht auf der Website des Projekts unter „Neuigkeiten“ (Link bei „About“). Aktualisiert wird mit `./buch aktualisieren`. Das Buch selbst fragt nirgends nach Neuem.

## Stand

Version 1.1.0. Ein Freundeskreis benutzt es, und für ihn ist es gebaut. Das heißt:

- Oberfläche, Tags und Zielsprache der Rezepte sind Deutsch. Eine Übersetzung gibt es nicht.
- Ein Skript prüft das Paket vom ersten Start bis zur zurückgespielten Sicherung ([tests/paket.py](tests/paket.py)), auf ARM und amd64. Die KI spielt dabei eine Attrappe: Wie gut Rezepte gelesen werden, hängt von deinem Modell ab.
- Zertifikate, Sicherung und Aktualisierung haben bisher wenige Menschen ausprobiert. Heb eine Kopie deiner Sicherungen woanders auf.
- Wer ein Konto hat, kann jedes Rezept ändern. Rollen gibt es nicht.
- Die Grundrezepte sind aus mehreren Quellen verglichen und gegengelesen, aber nicht alle hat schon jemand gekocht. Ausbeuten sind geschätzt.
- Nährwerte sind aus rohen Zutaten geschätzt.

Wovor es schützt und wovor nicht: [SECURITY.md](SECURITY.md). Mitmachen: [CONTRIBUTING.md](CONTRIBUTING.md).

## Mit KI gebaut

Code, Zeichnungen, Kochschule und Warenkunde sind mit Claude Code entstanden, unter menschlicher Leitung. Kochschule und Warenkunde nennen ihre Quellen; findest du einen Fehler, melde ihn bitte.

## Lizenz

[MIT](LICENSE). Nährwerte: Bundeslebensmittelschlüssel 4.0, Max Rubner-Institut, CC BY 4.0, und USDA FoodData Central. Einzelheiten in [NOTICE](NOTICE).
