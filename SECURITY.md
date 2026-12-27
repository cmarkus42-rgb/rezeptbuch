# Security

## Reporting a problem

Please report vulnerabilities privately through the "Security" tab of the repository ("Report a vulnerability"), not in a public issue. Say what you observed, how to reproduce it, and which version you run. English or German.

## How the package is closed

- **One door.** Only Caddy listens to the outside. The database, the web server and the reading service are reachable inside the Docker network only.
- **No administration from the web.** The admin interface of PocketBase, its settings, logs and backups answer 404 from outside, and a superuser token is refused there, too. You manage accounts on the server with `./buch konto`.
- **`LESEN=konto`** (default): without an account, pages, recipes, menus and the export are closed. The rule is enforced in the database and in the web server, not in the browser. New pages are closed until they are opened explicitly.
- **Accounts by invitation only.** A link works once and for seven days. No e-mail address is stored. Password attempts are limited per address.
- **Reading foreign pages.** The service that fetches recipe links refuses private and internal addresses, also after redirects, and gives up after a while.
- **Your own AI (MCP).** People connect their AI through OAuth with their own account. It can read and add, but not change or delete. Connections end after 180 days, or at once with a new password.
- **No cookies.** The sign-in lives in the local storage of the browser and is sent as a header, so a foreign page cannot ride on it. That is why the reading service can answer requests from any origin (CORS `*`).
- Containers run without root privileges where the program allows it, without extra capabilities, and two of them with a read-only file system.

`tests/paket.py` checks these points against a freshly built package, except the 180 days and redirects, which the unit tests cover.

## What it does not protect against

- **Photos have unguessable addresses, not locked ones.** Whoever is given the address of a photo can open it without an account. The address contains random characters and is only shown to people who can read the recipe.
- **Everybody with an account can edit every recipe.** That is the idea of a shared book. Versions and a trash bin undo mistakes; they do not stop someone who wants to do harm.
- **Someone with an account can keep the server busy**, with very large pages or many requests to your AI. Set a spending limit at your provider.
- **The operator sees everything**, private notes included. The database is not encrypted.
- **The AI you configure** receives what it is asked to read: texts, photos, dictations. Choose a provider you trust, or run a model yourself.
- Backups are not encrypted and lie on the same machine until you copy them away.
- In the first start the log of the database shows a link for creating a superuser. It is of no use from outside; do not publish the log anyway.

## Known advisories

`npm audit` reports SVGO and its dependencies. They are used by Astro while building and never see foreign input. `pip-audit` reports Pillow (CVE-2026-137940, no fix yet at the time of release). It concerns `ImageMath`, which this project does not use.
