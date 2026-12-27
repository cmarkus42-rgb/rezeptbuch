/// <reference path="../pb_data/types.d.ts" />

// Eigene KI verbinden (V38): je Verbindung ein Eintrag. Geheimnisse stehen nur als Prüfsumme da und sind für niemanden lesbar.
// Schreiben kann nur pb_hooks/ki.pb.js; sehen und trennen kann jeder nur die eigenen.
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  const eigene = "@request.auth.id != \"\" && nutzer = @request.auth.id";
  const geheim = (name) => ({ name, type: "text", max: 100, hidden: true });
  const zeit = (name) => ({ name, type: "number", hidden: true }); // Millisekunden
  app.save(new Collection({
    name: "ki_zugaenge", type: "base",
    listRule: `${eigene} && zugang != ""`, viewRule: `${eigene} && zugang != ""`, deleteRule: eigene, createRule: null, updateRule: null,
    fields: [
      { name: "nutzer", type: "relation", required: true, collectionId: users.id, maxSelect: 1, cascadeDelete: true },
      { name: "name", type: "text", required: true, max: 80 }, // wie sich die KI nennt
      { name: "client", type: "text", required: true, max: 3000, hidden: true },
      { name: "ziel", type: "text", required: true, max: 500, hidden: true },
      geheim("stempel"), // ändert sich mit dem Passwort
      geheim("code"), zeit("code_bis"), geheim("challenge"),
      geheim("zugang"), zeit("zugang_bis"), geheim("erneuern"), zeit("erneuern_bis"),
      geheim("zugang_vorher"), geheim("erneuern_vorher"), zeit("vorher_bis"),
      { name: "zuletzt", type: "date" },
      { name: "created", type: "autodate", onCreate: true },
    ],
    indexes: [
      "CREATE INDEX idx_ki_nutzer ON ki_zugaenge (nutzer)", "CREATE INDEX idx_ki_code ON ki_zugaenge (code)",
      "CREATE INDEX idx_ki_zugang ON ki_zugaenge (zugang)", "CREATE INDEX idx_ki_zugang_vorher ON ki_zugaenge (zugang_vorher)",
      "CREATE INDEX idx_ki_erneuern ON ki_zugaenge (erneuern)", "CREATE INDEX idx_ki_erneuern_vorher ON ki_zugaenge (erneuern_vorher)",
    ],
  }));
}, (app) => {
  app.delete(app.findCollectionByNameOrId("ki_zugaenge"));
});
