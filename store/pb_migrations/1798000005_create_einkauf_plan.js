/// <reference path="../pb_data/types.d.ts" />

// Einkaufszettel und Wochenplan gehören je einem Nutzer; niemand sonst liest oder ändert sie.
migrate((app) => {
  const nutzer = { name: "nutzer", type: "relation", required: true, collectionId: app.findCollectionByNameOrId("users").id, maxSelect: 1, cascadeDelete: true };
  const zeiten = [{ name: "created", type: "autodate", onCreate: true }, { name: "updated", type: "autodate", onCreate: true, onUpdate: true }];
  const eigene = "@request.auth.id != \"\" && nutzer = @request.auth.id";
  const regeln = {
    listRule: eigene, viewRule: eigene, createRule: eigene, deleteRule: eigene,
    updateRule: `${eigene} && (@request.body.nutzer:isset = false || @request.body.nutzer = @request.auth.id)`,
  };
  app.save(new Collection({
    name: "einkauf", type: "base", ...regeln,
    fields: [
      nutzer,
      { name: "zutat", type: "text", required: true, max: 300 },
      { name: "menge", type: "text", max: 40 },
      { name: "einheit", type: "text", max: 40 },
      { name: "quelle", type: "text", max: 60 }, // rezept:<id>, plan:<id>, menue:<id>; leer: selbst eingetragen
      { name: "herkunft", type: "text", max: 300 }, // Name dazu
      { name: "erledigt", type: "bool" },
      ...zeiten,
    ],
    indexes: ["CREATE INDEX idx_einkauf_nutzer ON einkauf (nutzer)"],
  }));
  app.save(new Collection({
    name: "plan", type: "base", ...regeln,
    fields: [
      nutzer,
      { name: "tag", type: "text", required: true, pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      { name: "rezept", type: "relation", required: true, collectionId: app.findCollectionByNameOrId("recipes").id, maxSelect: 1, cascadeDelete: true },
      { name: "personen", type: "number", required: true, onlyInt: true, min: 1, max: 99 },
      ...zeiten,
    ],
    indexes: ["CREATE INDEX idx_plan_nutzer_tag ON plan (nutzer, tag)"],
  }));
}, (app) => {
  app.delete(app.findCollectionByNameOrId("plan"));
  app.delete(app.findCollectionByNameOrId("einkauf"));
});
