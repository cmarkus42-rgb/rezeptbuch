/// <reference path="../pb_data/types.d.ts" />

// recipes hatte keine Zeitfelder; sortiert wurde nach der Kennung, und die ist zufällig.
// Vorhandene Rezepte behalten leere Felder, bis sie das nächste Mal gespeichert werden.
migrate((app) => {
  const recipes = app.findCollectionByNameOrId("recipes");
  recipes.fields.add(new AutodateField({ name: "created", onCreate: true }));
  recipes.fields.add(new AutodateField({ name: "updated", onCreate: true, onUpdate: true }));
  app.save(recipes);
}, (app) => {
  const recipes = app.findCollectionByNameOrId("recipes");
  recipes.fields.removeByName("created");
  recipes.fields.removeByName("updated");
  app.save(recipes);
});
