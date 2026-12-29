# Rezeptbuch

A cookbook that a circle of friends shares, on a server of your own. Everybody adds recipes, everybody cooks from them, and an evening with four courses gets a timetable. The interface is in German.

![Timetable for a menu: every step of soup, main course, side dish and dessert on one timeline, with drawn ingredients and their amounts](docs/bilder/ablauf.png)

Deutsch: [README.de.md](README.de.md)

## What it is like

**Pictures instead of tables.** Each recipe is a coloured page with drawn ingredients: more than three hundred drawings, and a photo of your own wherever you have one. It is made for a tablet on a stand in the kitchen: large type, few words, one step at a time.

| Collection | Recipe |
|---|---|
| ![Collection: coloured cards with drawn ingredients](docs/bilder/sammlung.png) | ![Recipe: title page on the left, ingredients with amounts on the right](docs/bilder/rezept.png) |

| Cooking school | A technique explains itself |
|---|---|
| ![Cooking school: cards of basic recipes, sorted by chapter](docs/bilder/kochschule.png) | ![Window explaining how to deglaze, with sources](docs/bilder/technik.png) |

| Cooking, step by step | Dark |
|---|---|
| ![One step on the whole screen, with the ingredients it needs](docs/bilder/kochen.png) | ![The same view of a recipe in dark colours](docs/bilder/rezept-dunkel.png) |

- **Adding recipes** from a link, from backups of Paprika, Mealie, Tandoor and Nextcloud Cookbook, or by hand. With an AI also from photos of cookbook pages and handwritten cards, from videos, from free text and by dictation. You look through everything before it is saved.
- **Menus with a timetable.** The steps of all dishes on one timeline, spread over several days if you like. Each step names its dish, what goes in and what comes out.
- **Cooking**: ingredients with amounts inside the step, amounts for any number of people, timers, reading aloud.
- **Shopping list and weekly plan** for each person, notes private or shared.
- **A cooking school**: 109 techniques and 100 basic recipes, from stock to kimchi. Tap a word like “ablöschen” in a recipe, and the technique explains itself. Every statement links its source.
- **Background on ingredients** for 68 of them, with sources, and estimated nutrition values.
- **Shared without fear**: versions of every recipe, a trash bin, protection against overwriting each other.
- **Your own AI** can be connected (MCP): it searches, plans and fills the shopping list. It can add, but not change or delete.
- **Accounts by invitation link**, with a user name and a password. No e-mail address, no cookies, no tracking, nothing loaded from other servers.

The screenshots show the example recipes that come with it. `werkzeuge/bildschirmfotos.mjs` makes them again.

## Run it

You need a Linux machine with Docker 25 or newer and an address that points to it.

```bash
git clone https://github.com/cmarkus42-rgb/rezeptbuch.git
cd rezeptbuch
cp .env.beispiel .env           # enter your address as SEITE_URL
./buch start                    # builds the first time
./buch konto anlegen anna       # your account; prints the password
./buch kochschule laden         # techniques and basic recipes
./buch beispiele laden          # eight recipes and a menu to try it
```

The certificate for HTTPS comes by itself. To try it on your own computer, enter `SEITE_URL=http://localhost`.

Four containers, about 120 MB of memory when idle: Caddy at the door, the website (Astro, Svelte), the database (PocketBase) and the service that reads recipes (FastAPI). A backup is made every night, and one command restores it. Everything else is in the handbook, in German: [operation](docs/betrieb.md), [AI](docs/ki.md), [legal points](docs/recht.md).

### With or without AI

It works without. Recipe pages that carry their recipe as structured data, as most do, are read without AI. Enter any service with an OpenAI-style interface, or an Ollama of your own, and it also reads photos and free text, translates into German and computes timetables. The [table](docs/ki.md) shows what needs it.

### Who can read it

By default only people with an account (`LESEN=konto`). Recipes and photos taken from elsewhere are often protected, so a closed book is the safe choice. `LESEN=offen` opens it for reading.

## Staying up to date

GitHub can mail you new versions: “Watch”, “Custom”, “Releases”. Without an account, use the feed; its address is on the project website under “Neuigkeiten” (link under “About”). Update with `./buch aktualisieren`. The book never checks for updates on its own.

## State

Version 1.1.0. One circle of friends uses it, and it was built for them. What that means:

- The interface, the tags and the target language of recipes are German. There is no translation.
- The package is tested from start to restored backup by a script ([tests/paket.py](tests/paket.py)) on ARM and amd64. The script plays the AI with a stand-in, so how well recipes are read depends on your model.
- Certificates, backups and updates have been tried by few people so far. Keep a copy of your backups elsewhere.
- Every person with an account can edit every recipe. There are no roles.
- The basic recipes were compiled from several sources each and proofread, but nobody has cooked them all. Yields are estimates.
- Nutrition values are estimates from raw ingredients.

What it protects against and what not: [SECURITY.md](SECURITY.md). Taking part: [CONTRIBUTING.md](CONTRIBUTING.md).

## Built with AI

The code, the drawings, the cooking school and the notes on ingredients were made with Claude Code, under human direction. The notes link their sources; if you find a mistake, please open an issue.

## License

[MIT](LICENSE). Nutrition data: Bundeslebensmittelschlüssel 4.0, Max Rubner-Institut, CC BY 4.0, and USDA FoodData Central. Details in [NOTICE](NOTICE).
