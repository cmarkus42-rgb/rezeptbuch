const FELDER = ["titel", "zutaten", "schritte", "tags", "kalorien", "portionen", "quell_url", "quell_typ", "sprache_quelle", "kapitel"];
const ZUSAMMEN = 10 * 60 * 1000; // Tags klickt man einzeln an: Was in zehn Minuten zusammenkommt, ist eine Fassung

function letzte(app, rezept) {
  return app.findRecordsByFilter("versionen", "rezept = {:rezept}", "-created", 1, 0, { rezept })[0] || null;
}

/** Inhalt eines Rezepts als einfaches Objekt; bild ist der Dateiname am Rezept. */
function inhalt(r) {
  const d = JSON.parse(JSON.stringify(r));
  const daten = { bild: d.bild || "" };
  for (const f of FELDER) daten[f] = d[f] === undefined ? null : d[f];
  return daten;
}

/** Hält den gespeicherten Stand fest; wer ist die Kennung des Kontos oder leer. */
function schreibe(app, id, wer) {
  const r = app.findRecordById("recipes", id);
  const neu = inhalt(r), vor = letzte(app, r.id);
  if (vor) {
    const alt = JSON.parse(vor.getString("daten"));
    const anders = Object.keys(neu).filter((k) => JSON.stringify(neu[k]) !== JSON.stringify(k === "kapitel" ? alt[k] || "" : alt[k]));
    if (!anders.length) return; // etwa nur in den Papierkorb gelegt
    const frisch = Date.now() - new Date(vor.getString("updated").replace(" ", "T")).getTime() < ZUSAMMEN;
    if (anders.length === 1 && anders[0] === "tags" && frisch && vor.getString("von") === wer) {
      vor.set("daten", neu);
      app.save(vor);
      return;
    }
  }
  const v = new Record(app.findCollectionByNameOrId("versionen"));
  v.set("rezept", r.id);
  v.set("von", wer);
  v.set("daten", neu);
  if (neu.bild) {
    // Eigene Kopie: Beim Austauschen löscht PocketBase das alte Bild am Rezept
    try { v.set("bild", $filesystem.fileFromPath(`${app.dataDir()}/storage/${r.baseFilesPath()}/${neu.bild}`)); } catch (e) { console.log("Fassung ohne Bild:", r.id, e); }
  }
  app.save(v);
}

module.exports = { letzte, schreibe };
