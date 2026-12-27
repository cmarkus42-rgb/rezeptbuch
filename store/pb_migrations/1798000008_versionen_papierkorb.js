/// <reference path="../pb_data/types.d.ts" />

// Papierkorb: recipes.geloescht. Versionen: jede Fassung eines Rezepts, geschrieben von pb_hooks/versionen.pb.js.
// Einladen darf nur, wem die Verwaltung users.darf_einladen gesetzt hat.
migrate((app) => {
  const da = "@request.auth.id != \"\"";
  const users = app.findCollectionByNameOrId("users");
  const recipes = app.findCollectionByNameOrId("recipes");
  recipes.fields.add(new DateField({ name: "geloescht" }));
  // Ohne Anmeldung ist ein Rezept im Papierkorb nicht zu sehen; endgültig löschen geht nur von dort
  recipes.listRule = recipes.viewRule = `geloescht = "" || ${da}`;
  recipes.deleteRule = `${da} && geloescht != ""`;
  app.save(recipes);

  app.save(new Collection({
    name: "versionen", type: "base",
    listRule: da, viewRule: da, createRule: null, updateRule: null, deleteRule: null, // schreibt nur der Hook
    fields: [
      { name: "rezept", type: "relation", required: true, collectionId: recipes.id, maxSelect: 1, cascadeDelete: true },
      { name: "von", type: "relation", collectionId: users.id, maxSelect: 1, cascadeDelete: false },
      { name: "daten", type: "json", required: true, maxSize: 8000000 },
      { name: "bild", type: "file", maxSelect: 1, maxSize: 10485760, mimeTypes: ["image/jpeg", "image/png", "image/webp", "image/gif"], thumbs: ["400x300"] },
      { name: "created", type: "autodate", onCreate: true },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
    indexes: ["CREATE INDEX idx_versionen_rezept ON versionen (rezept, created)"],
  }));

  users.fields.add(new BoolField({ name: "darf_einladen" }));
  // Das Recht gilt auch beim Einlösen: Ein Link von jemandem ohne Recht bringt nichts
  users.createRule += " && @request.body.darf_einladen:isset = false && einladung.von.darf_einladen = true";
  users.updateRule += " && @request.body.darf_einladen:isset = false";
  app.save(users);
  const einladungen = app.findCollectionByNameOrId("einladungen");
  einladungen.createRule += " && @request.auth.darf_einladen = true";
  app.save(einladungen);
}, (app) => {
  const einladungen = app.findCollectionByNameOrId("einladungen");
  einladungen.createRule = einladungen.createRule.replace(" && @request.auth.darf_einladen = true", "");
  app.save(einladungen);
  const users = app.findCollectionByNameOrId("users");
  users.createRule = users.createRule.replace(" && @request.body.darf_einladen:isset = false && einladung.von.darf_einladen = true", "");
  users.updateRule = users.updateRule.replace(" && @request.body.darf_einladen:isset = false", "");
  users.fields.removeByName("darf_einladen");
  app.save(users);
  app.delete(app.findCollectionByNameOrId("versionen"));
  const recipes = app.findCollectionByNameOrId("recipes");
  recipes.listRule = recipes.viewRule = "";
  recipes.deleteRule = "@request.auth.id != \"\"";
  recipes.fields.removeByName("geloescht");
  app.save(recipes);
});
