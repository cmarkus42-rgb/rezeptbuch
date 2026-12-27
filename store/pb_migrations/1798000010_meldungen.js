/// <reference path="../pb_data/types.d.ts" />

// Briefkasten: Wünsche und Fehler aus dem Freundeskreis. Jeder sieht nur die eigenen Meldungen.
// Abholen und beantworten darf nur, wem die Verwaltung users.postfach gesetzt hat: das Konto des Wächters (kueche/rezeptbuch.py).
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  users.fields.add(new BoolField({ name: "postfach" }));
  users.createRule += " && @request.body.postfach:isset = false";
  users.updateRule += " && @request.body.postfach:isset = false";
  app.save(users);

  const sehen = "@request.auth.id != \"\" && (von = @request.auth.id || @request.auth.postfach = true)";
  app.save(new Collection({
    name: "meldungen", type: "base",
    fields: [
      { name: "von", type: "relation", required: true, collectionId: users.id, maxSelect: 1, cascadeDelete: true },
      { name: "art", type: "select", required: true, maxSelect: 1, values: ["wunsch", "fehler"] },
      { name: "text", type: "text", required: true, max: 4000 },
      { name: "bilder", type: "file", maxSelect: 3, maxSize: 5242880, mimeTypes: ["image/jpeg", "image/png", "image/webp"], protected: true },
      { name: "seite", type: "text", max: 300 },
      { name: "geraet", type: "text", max: 300 }, // Browser, nur bei Fehlern
      { name: "stand", type: "select", maxSelect: 1, values: ["geplant", "erledigt", "abgelehnt"] }, // leer: angekommen
      { name: "antwort", type: "text", max: 1000 },
      { name: "geholt", type: "bool" }, // liegt im Ordner postfach/ des Projekts
      { name: "created", type: "autodate", onCreate: true },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
    indexes: ["CREATE INDEX idx_meldungen_von ON meldungen (von, created)"],
    listRule: sehen,
    viewRule: sehen,
    createRule: "@request.auth.id != \"\" && von = @request.auth.id && @request.body.stand:isset = false && @request.body.antwort:isset = false && @request.body.geholt:isset = false",
    updateRule: "@request.auth.postfach = true",
    deleteRule: null,
  }));
}, (app) => {
  app.delete(app.findCollectionByNameOrId("meldungen"));
  const users = app.findCollectionByNameOrId("users");
  users.createRule = users.createRule.replace(" && @request.body.postfach:isset = false", "");
  users.updateRule = users.updateRule.replace(" && @request.body.postfach:isset = false", "");
  users.fields.removeByName("postfach");
  app.save(users);
});
