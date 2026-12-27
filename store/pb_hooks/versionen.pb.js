/// <reference path="../pb_data/types.d.ts" />

// Schreibt jede Fassung eines Rezepts mit, egal ob sie von der Seite, aus n8n oder vom Küchen-Wächter kommt.
// Wer den Stand mitschickt, den er geöffnet hatte (X-Stand), überschreibt keine fremde Änderung.

// Die Anfrage läuft in einer Transaktion: Rezept und Fassung entstehen zusammen oder gar nicht,
// und zwischen Prüfen und Speichern kommt niemand dazwischen.
onRecordCreateRequest((e) => {
  const app = e.app;
  e.record.set("_wer", e.auth && e.auth.collection().name === "users" ? e.auth.id : "");
  app.runInTransaction((tx) => { e.app = tx; e.next(); });
  e.app = app;
}, "recipes");

onRecordUpdateRequest((e) => {
  const app = e.app;
  e.record.set("_wer", e.auth && e.auth.collection().name === "users" ? e.auth.id : "");
  app.runInTransaction((tx) => {
    const stand = e.requestInfo().headers["x_stand"];
    if (stand && stand !== (tx.findRecordById("recipes", e.record.id).getString("updated") || "leer")) {
      throw new ApiError(409, "Das Rezept wurde inzwischen geändert.", {});
    }
    e.app = tx;
    e.next();
  });
  e.app = app;
}, "recipes");

// Beim Speichern selbst, also vor der Antwort: Ein Fehler hier heißt auch für den Menschen „nicht gespeichert“.
onRecordCreate((e) => {
  e.next();
  require(`${__hooks}/fassung.js`).schreibe(e.app, e.record.id, e.record.getString("_wer"));
}, "recipes");

onRecordUpdate((e) => {
  const f = require(`${__hooks}/fassung.js`);
  // Rezepte von früher haben noch keine Fassung: erst den Stand vor dieser Änderung sichern
  if (!f.letzte(e.app, e.record.id)) f.schreibe(e.app, e.record.id, "");
  e.next();
  f.schreibe(e.app, e.record.id, e.record.getString("_wer"));
}, "recipes");
