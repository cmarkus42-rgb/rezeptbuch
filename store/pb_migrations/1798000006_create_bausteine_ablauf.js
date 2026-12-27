/// <reference path="../pb_data/types.d.ts" />

// bausteine: ein Rezept, zerlegt für Ablaufpläne; für alle gleich. ablauf: der Plan eines Nutzers zu einem Menü.
migrate((app) => {
  const zeiten = [{ name: "created", type: "autodate", onCreate: true }, { name: "updated", type: "autodate", onCreate: true, onUpdate: true }];
  const angemeldet = "@request.auth.id != \"\"", eigene = `${angemeldet} && nutzer = @request.auth.id`;
  app.save(new Collection({
    name: "bausteine", type: "base",
    listRule: angemeldet, viewRule: angemeldet, createRule: angemeldet, updateRule: angemeldet, deleteRule: null,
    fields: [
      { name: "rezept", type: "relation", required: true, collectionId: app.findCollectionByNameOrId("recipes").id, maxSelect: 1, cascadeDelete: true },
      { name: "stand", type: "text", required: true, max: 64 }, // Prüfsumme: ändert sich das Rezept, wird neu zerlegt
      { name: "teile", type: "json", required: true, maxSize: 200000 },
      { name: "maengel", type: "json", maxSize: 20000 },
      ...zeiten,
    ],
    indexes: ["CREATE UNIQUE INDEX idx_bausteine_rezept ON bausteine (rezept)"],
  }));
  app.save(new Collection({
    name: "ablauf", type: "base",
    listRule: eigene, viewRule: eigene, createRule: eigene, deleteRule: eigene,
    updateRule: `${eigene} && (@request.body.nutzer:isset = false || @request.body.nutzer = @request.auth.id)`,
    fields: [
      { name: "nutzer", type: "relation", required: true, collectionId: app.findCollectionByNameOrId("users").id, maxSelect: 1, cascadeDelete: true },
      { name: "menue", type: "relation", required: true, collectionId: app.findCollectionByNameOrId("menues").id, maxSelect: 1, cascadeDelete: true },
      { name: "datum", type: "text", required: true, pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      { name: "plan", type: "json", required: true, maxSize: 50000 },
      ...zeiten,
    ],
    indexes: ["CREATE UNIQUE INDEX idx_ablauf_nutzer_menue ON ablauf (nutzer, menue)"],
  }));
}, (app) => {
  app.delete(app.findCollectionByNameOrId("ablauf"));
  app.delete(app.findCollectionByNameOrId("bausteine"));
});
