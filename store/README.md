# Datenbank

PocketBase mit den Sammlungen, Regeln und Hooks des Rezeptbuchs.

- `pb_migrations/`: Sammlungen und Zugriffsregeln, laufen beim Start von selbst
- `pb_hooks/`: Fassungen und Papierkorb, Verbindung zur eigenen KI, Befehle für den Betreiber (`verwaltung.js`)
- `tagset.json`, `synonyms.json`: die festen Tags und was auf sie abgebildet wird
- `beispiele.json`, `warenkunde.json`: Beispielrezepte und Katalog der Warenkunde
- `tests/versionen.py`: prüft Regeln und Hooks an einer frischen Datenbank

Zum Entwickeln [PocketBase](https://pocketbase.io/docs/) als `store/pocketbase` ablegen, dann `cd store && ./pocketbase serve`. Geprüft mit 0.25.9 und 0.40.6.
