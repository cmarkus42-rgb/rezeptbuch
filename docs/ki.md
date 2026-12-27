# KI im Rezeptbuch

Das Buch läuft ohne KI. Mit ihr wird das Eintragen bequemer. Welche, entscheidest du: ein Dienst im Netz oder ein Modell im eigenen Haus.

| | ohne KI | mit KI |
|---|---|---|
| Rezeptseiten mit ausgezeichnetem Rezept, auf Deutsch | ja | ja |
| Fremdsprachige Seiten | in der Originalsprache | übersetzt |
| Amerikanische Maße | in der Zutatenliste umgerechnet | auch in den Schritten |
| Seiten ohne Auszeichnung, freier Text, YouTube, Instagram | nein | ja |
| Fotos, Kochbuchseiten, handgeschriebene Karten | nein | ja, wenn das Modell Bilder versteht |
| Tags | was die Seite mitbringt, sonst von Hand | werden vorgeschlagen |
| Ablaufplan für Menüs | nur für das Beispielmenü | ja |
| Bilder zu ungewohnten Zutatennamen | feste Regeln | werden zugeordnet |
| Von Hand eintragen, Sicherungen anderer Rezept-Apps, Kochen, Einkaufen, Wochenplan, Nährwerte, Warenkunde, Kochschule | ja | ja |

## Ein Dienst mit OpenAI-Schnittstelle

Die meisten Anbieter und auch vLLM, LM Studio und llama.cpp sprechen sie. In `.env`:

```ini
LLM_URL=https://api.example.com/v1
LLM_MODEL=name-des-modells
LLM_TOKEN=dein-schlüssel
```

Danach `./buch start`. Versteht das Modell keine Bilder, trägst du mit `LLM_FOTO_MODEL` ein zweites ein. Nimm ein Modell, das gut Deutsch kann und JSON zuverlässig ausgibt. Manche Dienste lehnen unsere Zusatzangaben ab; das Buch merkt es und fragt einfacher.

Was es kostet, hängt vom Anbieter ab. Setz dort eine Obergrenze: Jeder mit Konto kann Rezepte lesen lassen.

## Ollama

```ini
OLLAMA_URL=http://host.docker.internal:11434
OLLAMA_MODEL=name-des-modells
```

Das gilt für Ollama auf demselben Rechner; für einen anderen dessen Adresse eintragen. Ollama hört ab Werk nur auf `127.0.0.1`. Damit das Buch es aus dem Container erreicht, braucht Ollama `OLLAMA_HOST=0.0.0.0`; sperre den Port 11434 dann in der Firewall nach außen.

Sind beide eingetragen, nimmt das Buch für Text zuerst den Dienst unter `LLM_URL` und weicht auf Ollama aus, wenn er ausfällt. Fotos liest dann Ollama.

## Diktat

Der Mikrofon-Knopf erscheint, wenn eine Spracherkennung eingetragen ist. Es geht jeder Dienst mit der Schnittstelle `/audio/transcriptions`, auch ein eigener Server mit Whisper:

```ini
SPRACHE_URL=https://api.example.com/v1
SPRACHE_MODEL=whisper-1
SPRACHE_TOKEN=dein-schlüssel
```

## Eigene KI jedes Einzelnen

Unabhängig davon kann jeder im Kreis die eigene KI mit dem Buch verbinden (MCP): unter „Ich“, „Deine KI verbinden“. Sie sucht dann Rezepte, stellt Menüs zusammen und füllt Einkaufszettel und Wochenplan. Sie legt an und trägt ein, ändern und löschen kann sie nichts. Dafür muss das Buch unter einer öffentlichen HTTPS-Adresse stehen.

## Was wohin geht

An den Dienst unter `LLM_URL` gehen Texte und Fotos, die jemand lesen lässt, Seiten hinter eingefügten Links, Zutatennamen und beim Ablaufplan das Rezept. Private Notizen gehen nicht dorthin, außer beim Diktieren: Dann bekommt der Dienst das Gesprochene. Mit einem Modell im eigenen Netz bleibt alles bei dir.
