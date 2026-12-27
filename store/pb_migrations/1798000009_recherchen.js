/// <reference path="../pb_data/types.d.ts" />

// Recherchen zu Gerichten („Raffinessen“) und Zutaten („Warenkunde“): für alle gleich, geschrieben vom Dienst im Namen des Fragenden.
migrate((app) => {
  const angemeldet = "@request.auth.id != \"\"";
  app.save(new Collection({
    name: "recherchen",
    type: "base",
    fields: [
      { name: "art", type: "select", required: true, maxSelect: 1, values: ["gericht", "zutat"] },
      { name: "thema", type: "text", required: true, max: 80 }, // klein geschrieben, einfache Leerzeichen
      { name: "stand", type: "select", required: true, maxSelect: 1, values: ["laeuft", "fertig", "fehler"] },
      { name: "ergebnis", type: "json", maxSize: 200000 },
      { name: "created", type: "autodate", onCreate: true },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
    indexes: ["CREATE UNIQUE INDEX idx_recherchen_thema ON recherchen (art, thema)"],
    listRule: angemeldet,
    viewRule: angemeldet,
    createRule: angemeldet,
    updateRule: angemeldet,
    deleteRule: null,
  }));
}, (app) => {
  app.delete(app.findCollectionByNameOrId("recherchen"));
});
