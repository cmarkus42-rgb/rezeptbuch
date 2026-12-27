# Contributing

Issues and pull requests are welcome in German or English. For anything larger than a fix, open an issue first and say what you want to be able to do while cooking, not only what should change.

## Working on the code

You need Node 24, Python 3.12 and a [PocketBase](https://pocketbase.io/docs/) binary at `store/pocketbase`.

```bash
cd store && ./pocketbase serve                                  # database, port 8090
cd ext && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt && .venv/bin/pip install pytest pytest-asyncio
cd ext && .venv/bin/uvicorn app.main:app --port 8042            # reading service, settings in ext/.env
cd ui && npm ci && npm run dev                                  # website, port 4321
```

Checks, the same ones that run in CI:

```bash
cd ui && node --test tests/*.mjs && npm run build
cd ext && .venv/bin/python -m pytest -q tests
python3 store/tests/versionen.py      # rules and hooks, on a fresh database
python3 tests/paket.py                # the whole package with Docker, about a minute
```

## Rules of the house

- The interface, the comments and most identifiers are German. Please keep it that way inside existing files.
- The interface uses pictures and few words. A new button needs an explanation in `ui/src/lib/bilderbuch/hilfe.ts`; the carrot points at it.
- Access is decided in the database (`store/pb_migrations`, `store/pb_hooks`), never only in the interface. New rules get a line in `store/tests/versionen.py`.
- Everything works without AI or says clearly that it does not.
- Pages load nothing from other servers: no fonts, no scripts, no counters.
- Nothing personal and nothing machine-specific in the source. Addresses and keys are settings.
- No text or photos from other people's recipes in the repository, not in tests either.
- Migrations that are out are never changed, only followed by new ones.

One topic per pull request. Say what you checked and what you could not check.
