// Befehle und Einstellungen für den Betreiber; eingehängt in verwaltung.pb.js.
const NAME = /^[a-z0-9äöüß][a-z0-9äöüß._-]{1,29}$/; // wie in ui/src/lib/bilderbuch/konto.ts
const schluss = (text) => { console.log(text); $os.exit(1); };
const neuesPasswort = () => $security.randomStringWithAlphabet(14, "abcdefghijkmnpqrstuvwxyz23456789");
const lies = (weg) => JSON.parse(toString($os.readFile(weg)));

function finde(name) {
  try { return $app.findFirstRecordByData("users", "benutzername", name); } catch (_) { return null; }
}

function konto(args) {
  const [was, roh] = args, name = String(roh || "").trim().toLowerCase();
  if (was === "liste") {
    const alle = $app.findRecordsByFilter("users", "id != ''", "benutzername", 0, 0);
    for (const u of alle) console.log(`${u.getString("benutzername") || "(ohne Benutzername)"}${u.getBool("darf_einladen") ? "  darf einladen" : ""}${u.getBool("postfach") ? "  liest das Postfach" : ""}`);
    if (!alle.length) console.log("Noch keine Konten.");
    return;
  }
  if (!["anlegen", "passwort", "einladen"].includes(was) || !name) schluss("Aufruf: konto anlegen|passwort|einladen <benutzername>, oder: konto liste");
  const da = finde(name);
  if (was === "anlegen") {
    if (!NAME.test(name)) schluss("Der Benutzername braucht 2 bis 30 Zeichen: Buchstaben, Ziffern, Punkt und Strich, keine Leerzeichen.");
    if (da) schluss(`Das Konto „${name}“ gibt es schon. Neues Passwort: konto passwort ${name}`);
    const u = new Record($app.findCollectionByNameOrId("users")), passwort = neuesPasswort();
    u.load({ benutzername: name, name: String(roh).trim(), darf_einladen: true, postfach: true });
    u.setPassword(passwort);
    $app.save(u);
    console.log(`Konto angelegt. Es darf einladen und liest Wünsche und Fehlermeldungen.\n\n  Benutzername  ${name}\n  Passwort      ${passwort}\n\nÄndere das Passwort nach dem ersten Anmelden unter „Ich“.`);
    return;
  }
  if (!da) schluss(`Das Konto „${name}“ gibt es nicht. Alle Konten: konto liste`);
  if (was === "einladen") {
    da.set("darf_einladen", true); $app.save(da);
    console.log(`„${name}“ darf jetzt einladen.`);
    return;
  }
  const passwort = neuesPasswort();
  da.setPassword(passwort); $app.save(da); // beendet alle Anmeldungen und verbundenen KIs
  console.log(`Neues Passwort für „${name}“: ${passwort}\nAlle Geräte müssen sich damit neu anmelden.`);
}

/** Feste Kennungen: So lassen sich die Beispiele wieder entfernen, ohne Eigenes zu treffen. */
const kennung = (art, nr) => `beispiel${art}${String(nr).padStart(6, "0")}`;
function beispiele(args) {
  const d = lies(`${__hooks}/../beispiele.json`);
  const weg = (sammlung, id) => { try { $app.delete($app.findRecordById(sammlung, id)); return 1; } catch (_) { return 0; } };
  if (args[0] === "entfernen") {
    let n = 0;
    for (let i = 0; i < 100; i++) { weg("menues", kennung("m", i)); n += weg("recipes", kennung("r", i)); }
    console.log(`${n} Beispielrezepte entfernt.`);
    return;
  }
  if (args[0] !== "laden") schluss("Aufruf: beispiele laden|entfernen");
  const lege = (sammlung, id, werte) => {
    try { $app.findRecordById(sammlung, id); return 0; } catch (_) { /* fehlt noch */ }
    const r = new Record($app.findCollectionByNameOrId(sammlung));
    r.load(werte); r.set("id", id); $app.save(r);
    return 1;
  };
  let n = 0;
  d.rezepte.forEach((r, i) => {
    const zutaten = r.zutaten.map(([menge, einheit, zutat]) => ({ menge: menge || null, einheit: einheit || null, zutat, rohtext: [menge, einheit, zutat].filter(Boolean).join(" ") }));
    n += lege("recipes", kennung("r", i), { titel: r.titel, portionen: r.portionen, zutaten, schritte: r.schritte, tags: r.tags, quell_typ: "manual" });
    // schon zerlegt: So gibt es zum Beispielmenü auch ohne KI einen Ablaufplan
    if (r.bausteine) lege("bausteine", kennung("b", i), { rezept: kennung("r", i), stand: r.stand, teile: r.bausteine, maengel: [] });
  });
  d.menues.forEach((m, i) => lege("menues", kennung("m", i), { titel: m.titel, personen: m.personen, notizen: m.notizen, gaenge: m.gaenge.map(([gang, nr]) => ({ gang, rezept: kennung("r", nr) })) }));
  console.log(n ? `${n} Beispielrezepte geladen. Weg damit: beispiele entfernen` : "Die Beispiele sind schon da.");
}

const thema = (t) => t.replace(/[\\"'„“”‚‘’`]/g, "").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 80).trim(); // wie norm() im Dienst
function warenkunde(args) {
  const alle = lies(args[0] || `${__hooks}/../warenkunde.json`), sammlung = $app.findCollectionByNameOrId("recherchen");
  let n = 0;
  $app.runInTransaction((tx) => {
    for (const e of alle) for (const t of [...new Set([e.thema, ...(e.auch || [])].map(thema))]) {
      let r = null;
      try { r = tx.findFirstRecordByFilter("recherchen", "art = 'zutat' && thema = {:t}", { t }); } catch (_) { r = new Record(sammlung); }
      r.load({ art: "zutat", thema: t, stand: "fertig", ergebnis: { ...e.ergebnis, von: "katalog" } });
      tx.save(r); n++;
    }
  });
  console.log(`Warenkunde zu ${alle.length} Zutaten eingelesen (${n} Namen).`);
}

function sicherung(args) {
  if (!/^[a-z0-9_-]+\.zip$/.test(args[0] || "")) schluss("Aufruf: sicherung <name>.zip");
  $app.createBackup(new Context(), args[0]);
}

/** Nur im fertigen Paket (REZEPTBUCH_PAKET=1): Sicherung, Adresse der Besucher hinter Caddy, Bremse gegen Passwortraten. */
function einstellungen(app) {
  if ($os.getenv("REZEPTBUCH_PAKET") !== "1") return;
  const s = app.settings(), vorher = JSON.stringify(s);
  s.meta.appName = "Rezeptbuch";
  s.meta.appURL = $os.getenv("SEITE_URL") || s.meta.appURL;
  s.backups.cron = $os.getenv("SICHERUNG_ZEIT") || "";
  s.backups.cronMaxKeep = parseInt($os.getenv("SICHERUNG_BEHALTEN") || "14", 10) || 14;
  s.trustedProxy.headers = ["X-Forwarded-For"];
  s.trustedProxy.useLeftmostIP = false;
  s.rateLimits.enabled = true;
  s.rateLimits.rules = [
    { label: "users:authWithPassword", audience: "", duration: 60, maxRequests: 10 },
    { label: "_superusers:authWithPassword", audience: "", duration: 60, maxRequests: 5 },
    { label: "users:create", audience: "", duration: 60, maxRequests: 10 },
    { label: "einladungen:view", audience: "", duration: 60, maxRequests: 30 },
  ];
  if (JSON.stringify(s) !== vorher) app.save(s);
}

module.exports = { sicherung, konto, beispiele, warenkunde, einstellungen };
