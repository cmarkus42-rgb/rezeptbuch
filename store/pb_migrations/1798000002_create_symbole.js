/// <reference path="../pb_data/types.d.ts" />

// Gemeinsames Bildwörterbuch: welches Piktogramm zu welchem Zutatentext gehört.
// bild leer: das Sprachmodell hat nichts Passendes gefunden. wunsch: jemand möchte dafür ein Bild.
migrate((app) => {
  const angemeldet = "@request.auth.id != \"\"";
  app.save(new Collection({
    name: "symbole",
    type: "base",
    fields: [
      { name: "zutat", type: "text", required: true, max: 200 }, // klein geschrieben, einfache Leerzeichen
      { name: "bild", type: "text", required: false, max: 40 },
      { name: "wunsch", type: "bool" },
      { name: "gemeldet", type: "bool" },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
    indexes: ["CREATE UNIQUE INDEX idx_symbole_zutat ON symbole (zutat)"],
    listRule: "",
    viewRule: "",
    createRule: angemeldet,
    updateRule: angemeldet,
    deleteRule: null,
  }));
}, (app) => {
  app.delete(app.findCollectionByNameOrId("symbole"));
});
