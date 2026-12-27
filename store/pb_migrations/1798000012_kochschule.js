/// <reference path="../pb_data/types.d.ts" />

// Kochschule: Grundrezepte sind gewöhnliche Rezepte mit einem Kapitel und der Lehre dazu (Worauf es ankommt, Rettung, Quellen).
// Erklärungen zu Techniken liegen neben der Warenkunde in recherchen.
migrate((app) => {
  const recipes = app.findCollectionByNameOrId("recipes");
  recipes.fields.add(new SelectField({ name: "kapitel", maxSelect: 1, values: ["fonds", "saucen", "pasten", "teige", "koerner", "eier_milch", "eingelegt", "suess"] }));
  recipes.fields.add(new JSONField({ name: "lehre", maxSize: 60000 }));
  app.save(recipes);
  const recherchen = app.findCollectionByNameOrId("recherchen");
  recherchen.fields.getByName("art").values = ["gericht", "zutat", "technik"];
  app.save(recherchen);
}, (app) => {
  const recipes = app.findCollectionByNameOrId("recipes");
  recipes.fields.removeByName("kapitel");
  recipes.fields.removeByName("lehre");
  app.save(recipes);
  const recherchen = app.findCollectionByNameOrId("recherchen");
  for (const r of app.findRecordsByFilter("recherchen", "art = 'technik'", "", 0, 0)) app.delete(r);
  recherchen.fields.getByName("art").values = ["gericht", "zutat"];
  app.save(recherchen);
});
