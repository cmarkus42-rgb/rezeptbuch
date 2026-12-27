"""Zerlegt ein Rezept in planbare Bausteine: Zutaten und Vorprodukte rein, ein Ergebnis raus.

Das Sprachmodell formuliert und ordnet zu. Ob das Ergebnis vollständig und widerspruchsfrei ist,
prüft dieses Programm; bei Mängeln bekommt das Modell sie genannt und versucht es erneut.
"""

import hashlib
import json
import re
from pathlib import Path

from app.services.ollama_client import lies_json, ollama_generate

_SYSTEM = (Path(__file__).parent.parent / "prompts" / "bausteine.txt").read_text(encoding="utf-8")
_VERSION = 1  # erhöhen, wenn alte Zerlegungen nicht mehr taugen
VERSUCHE = 3
_GERAETE = ["ofen", "herd", "grill", "kuehlschrank", "keins"]
_TEXT = {"type": "string"}
_ZAHL = {"type": "integer", "minimum": 0}


def _objekt(**felder) -> dict:
    return {"type": "object", "properties": felder, "required": list(felder), "additionalProperties": False}


def _liste(was: dict) -> dict:
    return {"type": "array", "items": was}


SCHEMA = _objekt(bausteine=_liste(_objekt(
    id=_TEXT, titel=_TEXT, text=_TEXT, zutaten=_liste(_objekt(nr=_ZAHL, anteil=_TEXT)), vorprodukte=_liste(_TEXT), ergebnis=_TEXT,
    aktiv_min=_ZAHL, warten_min=_ZAHL, geraet={"type": "string", "enum": _GERAETE}, temp_c=_ZAHL, haltbar_std=_ZAHL, aufwaermen_min=_ZAHL,
)))


def stand(rezept: dict) -> str:
    """Prüfsumme über alles, was die Zerlegung beeinflusst."""
    zutaten = [[z.get("menge"), z.get("einheit"), z.get("zutat")] for z in rezept.get("zutaten") or []]
    inhalt = json.dumps([_VERSION, rezept.get("portionen"), zutaten, rezept.get("schritte") or []], ensure_ascii=False)
    return hashlib.sha256(inhalt.encode()).hexdigest()


_ANGABE = re.compile(r"(\d+)(?:\s*(?:bis|–|-)\s*(\d+))?\s*(Minuten?|Min\.|Stunden?|Std\.|°C)")


def _angaben(text: str) -> dict[tuple, str]:
    """Zeiten und Temperaturen, vergleichbar gemacht: „25–30 Min.“ ist „25 bis 30 Minuten“."""
    return {(m[1], m[2], m[3][0]): m[0] for m in _ANGABE.finditer(text)}


def pruefe(rezept: dict, teile: list[dict]) -> tuple[list[str], list[str]]:
    """(Fehler, Mängel): Mit Fehlern lässt sich nicht planen, Mängel sollte ein Mensch ansehen."""
    zutaten = rezept.get("zutaten") or []
    if not teile:
        return ["Es gibt keinen Baustein."], []
    fehler: list[str] = []
    ids: list[str] = []
    for b in teile:
        for v in b["vorprodukte"]:
            if v not in ids:
                fehler.append(f"{b['id']}: Vorprodukt {v} ist kein früherer Baustein.")
        if b["id"] in ids:
            fehler.append(f"Die id {b['id']} kommt doppelt vor.")
        ids.append(b["id"])
        for z in b["zutaten"]:
            if not 1 <= z["nr"] <= len(zutaten):
                fehler.append(f"{b['id']}: Zutat {z['nr']} gibt es nicht.")
        if b["aktiv_min"] + b["warten_min"] == 0:
            fehler.append(f"{b['id']}: Die Dauer fehlt.")
    genutzt = [v for b in teile for v in b["vorprodukte"]]
    for b in teile[:-1]:
        if (n := genutzt.count(b["id"])) != 1:
            fehler.append(f"Das Ergebnis von {b['id']} ({b['ergebnis']}) wird {n}-mal weiterverwendet, richtig ist genau einmal.")

    maengel: list[str] = []
    da = {z["nr"] for b in teile for z in b["zutaten"]}
    if fehlt := [f"{i} ({z.get('zutat')})" for i, z in enumerate(zutaten, 1) if i not in da]:
        maengel.append("Diese Zutaten fehlen: " + ", ".join(fehlt))
    alt, neu = _angaben(" ".join(rezept.get("schritte") or [])), _angaben(" ".join(b["text"] for b in teile))
    maengel += [f"Die Angabe „{t}“ aus dem Rezept fehlt im Text." for k, t in alt.items() if k not in neu]
    maengel += [f"Die Angabe „{t}“ steht nicht im Rezept." for k, t in neu.items() if k not in alt]
    return fehler, maengel


def _vorlaeufer(teile: list[dict], id: str) -> set[str]:
    direkt = next((b["vorprodukte"] for b in teile if b["id"] == id), [])
    return {v for d in direkt for v in {d, *_vorlaeufer(teile[: [b["id"] for b in teile].index(id)], d)}}


def _begradige(teile: list[dict]) -> None:
    """„b1 geht in b2 und b3, b2 geht in b3“: Dass b1 auch in b3 steckt, folgt schon daraus."""
    for i, b in enumerate(teile):
        davor = teile[:i]
        b["vorprodukte"] = [v for v in dict.fromkeys(b["vorprodukte"]) if not any(v in _vorlaeufer(davor, w) for w in b["vorprodukte"] if w != v)]


def _notbehelf(teile: list[dict]) -> tuple[list[dict], list[str]]:
    """Geteilte Ergebnisse gehören dem Baustein, der sie im Text nennt, liegengebliebene zum Anrichten."""
    teile, hinweise = [{**b, "vorprodukte": list(b["vorprodukte"])} for b in teile], []
    for b in teile[:-1]:
        abnehmer = [x for x in teile if b["id"] in x["vorprodukte"]]
        if not abnehmer:
            teile[-1]["vorprodukte"].append(b["id"])
            hinweise.append(f"Wofür „{b['ergebnis']}“ gebraucht wird, ist unklar.")
        elif len(abnehmer) > 1:
            staemme = {w[:5] for w in re.findall(r"\w{4,}", b["ergebnis"].lower())}
            bleibt = max(abnehmer, key=lambda x: len(staemme & {w[:5] for w in re.findall(r"\w{4,}", x["text"].lower())}))
            for x in abnehmer:
                if x is not bleibt:
                    x["vorprodukte"].remove(b["id"])
                    hinweise.append(f"„{b['ergebnis']}“ wird auch für „{x['titel']}“ gebraucht.")
    return teile, hinweise


def zerlege(rezept: dict, url: str, model: str, token: str = "") -> tuple[list[dict], list[str]]:
    """Bausteine und verbliebene Mängel. ValueError, wenn sich mit keinem Versuch planen lässt."""
    zutaten = "\n".join(
        f"{i}. " + " ".join(str(x) for x in (z.get("menge"), z.get("einheit"), z.get("zutat")) if x)
        for i, z in enumerate(rezept.get("zutaten") or [], 1)
    )
    schritte = "\n".join(f"{i}. {s}" for i, s in enumerate(rezept.get("schritte") or [], 1))
    aufgabe = f"{rezept['titel']}, {rezept.get('portionen') or 4} Portionen\n\nZutaten:\n{zutaten}\n\nSchritte:\n{schritte}"
    prompt, bestes, notfalls, fehler = aufgabe, None, None, ["Keine lesbare Antwort."]
    for _ in range(VERSUCHE):
        antwort = ollama_generate(url, model, prompt, system=_SYSTEM, token=token, timeout=120.0, schema=SCHEMA)
        try:
            teile = [dict(b) for b in lies_json(antwort)["bausteine"]]
            _begradige(teile)
            fehler, maengel = pruefe(rezept, teile)
            if fehler:
                ersatz, hinweise = _notbehelf(teile)
                offen, dazu = pruefe(rezept, ersatz)
                if not offen:
                    notfalls = ersatz, hinweise + dazu
        except (ValueError, KeyError, TypeError):
            fehler, maengel = ["Die Antwort war kein vollständiges JSON-Objekt."], []
        if not fehler and (bestes is None or len(maengel) < len(bestes[1])):
            bestes = teile, maengel
        if not fehler and not maengel:
            break
        beanstandet = "\n- ".join(fehler + maengel)
        prompt = f"{aufgabe}\n\nDein letzter Versuch:\n{antwort}\n\nBitte korrigieren und alles neu ausgeben:\n- {beanstandet}"
    if bestes is None:
        bestes = notfalls
    if bestes is None:
        raise ValueError("; ".join(fehler))
    return bestes
