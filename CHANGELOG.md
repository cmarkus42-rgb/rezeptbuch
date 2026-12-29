# Änderungen

## Nachtrag (28. Dezember 2026)

- Die Suche auf der Startseite findet auch Techniken; antippen öffnet die Erklärung.
- Die Kochschule hat eine eigene Suche für Techniken und Grundrezepte, auch nach Zutaten.
- Unter der Sammlung führt ein Link zum Projekt, für alle, die selbst eins aufsetzen wollen.

## 1.1.0 (27. Dezember 2026)

- Kochschule: 109 Techniken und 100 Grundrezepte aus vielen Küchen, jede Aussage mit Quelle. Laden mit `./buch kochschule laden`, auch nach dem Aktualisieren von 1.0.0
- In Rezepten und beim Kochen lassen sich Techniken wie „ablöschen“ antippen und erklären sich
- Beim Anlegen eines Rezepts lässt sich wählen, ob es zu den Grundrezepten gehört
- Warenkunde: vier Sätze neu formuliert, die ihrer Quelle zu nahe waren. Wer schon 1.0.0 hat, liest sie mit `./buch warenkunde` neu ein
- Die Verwaltung der Datenbank ist von außen jetzt auch gesperrt, wenn jemand die Datenbank ohne das Paket betreibt; die Bremse gegen Passwortraten lässt sich dort mit `BREMSE=1` einschalten

## 1.0.0 (27. Dezember 2026)

Erste öffentliche Fassung.

- Paket für den eigenen Server: vier Container, eine Adresse, bedient mit `./buch`
- `LESEN=konto` oder `offen`: Wer darf Rezepte sehen?
- Jeder KI-Dienst mit OpenAI-Schnittstelle, Ollama oder keine KI
- Sicherung jede Nacht, Zurückspielen mit einem Befehl
- Acht Beispielrezepte, ein Menü mit Ablaufplan und Warenkunde zu 68 Zutaten
