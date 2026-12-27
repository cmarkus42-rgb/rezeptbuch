"""Baut den Nährwertkatalog fürs Rezeptbuch: ein Datensatz je Bild, dazu Varianten.

Quellen (nicht im Projekt, nur zum Neubauen nötig):
  BLS 4.0, https://blsdb.de/download, CC BY 4.0, Max Rubner-Institut (2025), DOI 10.25826/Data20251217-134202-0
  USDA FoodData Central, SR Legacy 2018-04, gemeinfrei: https://fdc.nal.usda.gov/download-datasets

Aufruf: python ext/scripts/naehrwerte.py BLS_4_0_Daten_2025_DE.xlsx ordner-mit-usda-csv   (braucht openpyxl)
"""

import csv
import json
import re
import sys
from pathlib import Path

HIER = Path(__file__).parent
WURZEL = HIER.parent.parent
FELDER = ["kcal", "eiweiss", "fett", "gesaettigt", "kohlenhydrate", "zucker", "ballast", "salz", "kalium", "calcium", "magnesium", "eisen", "zink"]
BLS = ["ENERCC", "PROT625", "FAT", "FASAT", "CHO", "SUGAR", "FIBT", "NACL", "K", "CA", "MG", "FE", "ZN"]
USDA = {"1008": "kcal", "1003": "eiweiss", "1004": "fett", "1258": "gesaettigt", "1005": "kohlenhydrate", "2000": "zucker", "1079": "ballast",
        "1093": "salz", "1092": "kalium", "1087": "calcium", "1090": "magnesium", "1089": "eisen", "1095": "zink"}


def zahl(wert) -> float:
    try:
        return float(str(wert).replace(",", ".").lstrip("<"))
    except ValueError:  # „-“ heißt nicht bestimmt
        return 0.0


def lies_bls(datei: str) -> dict[str, tuple[str, list[float]]]:
    if datei.endswith(".json"):
        zeilen = iter(json.loads(Path(datei).read_text(encoding="utf-8")))
    else:
        import openpyxl

        zeilen = openpyxl.load_workbook(datei, read_only=True).worksheets[0].iter_rows(values_only=True)
    kopf = next(zeilen)
    spalten = [next(i for i, k in enumerate(kopf) if str(k).startswith(f"{b} ") and "100g" in str(k)) for b in BLS]
    return {z[0]: (z[1], [zahl(z[i]) for i in spalten]) for z in zeilen if z[0]}


def lies_usda(ordner: str) -> dict[str, tuple[str, list[float]]]:
    with open(f"{ordner}/food.csv", encoding="utf-8") as f:
        namen = {z["fdc_id"]: z["description"] for z in csv.DictReader(f)}
    werte: dict[str, dict[str, float]] = {}
    with open(f"{ordner}/food_nutrient.csv", encoding="utf-8") as f:
        for z in csv.DictReader(f):
            if feld := USDA.get(z["nutrient_id"]):
                werte.setdefault(z["fdc_id"], {})[feld] = zahl(z["amount"])
    aus = {}
    for nr, name in namen.items():
        w = werte.get(nr, {})
        w["salz"] = w.get("salz", 0) * 2.54 / 1000  # Natrium in mg
        w["kohlenhydrate"] = max(0, w.get("kohlenhydrate", 0) - w.get("ballast", 0))  # dort samt Ballaststoffen
        aus[name] = (f"u{nr}", [w.get(f, 0.0) for f in FELDER])
    return aus


def suche(frage: str, bls: dict) -> str:
    worte = [w for w in re.split(r"[\s,]+", frage.lower()) if w not in ("mind.", "")]
    muster = [re.compile((r"(?<![a-zäöüß])" if i == 0 else "") + re.escape(w)) for i, w in enumerate(worte)]
    treffer = [(not name.lower().startswith(worte[0]), len(name), code) for code, (name, _) in bls.items()
               if code[0] not in "XY" and all(m.search(name.lower()) for m in muster)]
    if not treffer:
        raise LookupError(f"Nichts gefunden: {frage}")
    return min(treffer)[2]


def baue(bls: dict, usda: dict) -> dict:
    grund, varianten, namen, fehler = {}, [], {}, []
    for zeile in (HIER / "icons.txt").read_text(encoding="utf-8").splitlines():
        if not zeile.strip() or zeile[0] == "#":
            continue
        links, rechts = zeile.split(":", 1)
        was, stueck, dichte, muster = ([t.strip() for t in rechts.split("|", 3)] + [""])[:4]
        ungefaehr, was = was.startswith("~"), was.lstrip("~")
        mal = 1.0
        if m := re.match(r"([\d.]+)\*", was):
            mal, was = float(m[1]), was[m.end():]
        if was == "-":
            code, name, werte = "", "", [0.0] * len(FELDER)
        elif was.startswith("u:"):
            if was[2:] not in usda:
                fehler.append(f"{links}: nicht bei USDA: {was[2:]}")
                continue
            name, (code, werte) = was[2:], usda[was[2:]]
        else:
            was = was.lstrip("=")
            try:
                code = was if was in bls else suche(was, bls)
            except LookupError as exc:
                fehler.append(f"{links}: {exc}")
                continue
            name, werte = bls[code]
        satz = [[round(w * mal, 2 if FELDER[i] in ("salz", "eisen", "zink") else 1) for i, w in enumerate(werte)], float(stueck or 0), float(dichte or 1), code, int(ungefaehr)]
        namen[links] = (name, satz)
        if "/" in links:
            varianten.append([links.split("/")[0].split(","), muster, satz])
        else:
            grund[links] = satz
    if fehler:
        raise SystemExit("\n".join(fehler))
    bilder = set(json.loads((WURZEL / "ext/app/data/symbole.json").read_text(encoding="utf-8")))
    if fehlt := bilder - grund.keys():
        raise SystemExit(f"Bild ohne Nährwerte, bitte in icons.txt ergänzen: {sorted(fehlt)}")
    if fremd := grund.keys() - bilder:
        raise SystemExit(f"Nährwerte ohne Bild: {sorted(fremd)}")
    for links, (name, satz) in namen.items():
        print(f"{links:32} {'~' if satz[4] else ' '}{satz[0][0]:6.0f} kcal  {satz[3]:8} {name}")
    return {"felder": FELDER, "bilder": grund, "varianten": varianten}


if __name__ == "__main__":
    ergebnis = baue(lies_bls(sys.argv[1]), lies_usda(sys.argv[2]))
    ziel = WURZEL / "ui/src/lib/bilderbuch/naehrwerte.json"
    zeilen = [f'"felder": {json.dumps(ergebnis["felder"])}']
    kurz = {"separators": (",", ":"), "ensure_ascii": False}
    zeilen.append('"bilder": {\n' + ",\n".join(f'"{n}":{json.dumps(s, **kurz)}' for n, s in ergebnis["bilder"].items()) + "\n}")
    zeilen.append('"varianten": [\n' + ",\n".join(json.dumps(v, **kurz) for v in ergebnis["varianten"]) + "\n]")
    ziel.write_text("{\n" + ",\n".join(zeilen) + "\n}\n", encoding="utf-8")
    print(len(ergebnis["bilder"]), "Bilder,", len(ergebnis["varianten"]), "Varianten →", ziel, ziel.stat().st_size, "Bytes")
