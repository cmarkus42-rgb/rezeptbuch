/// <reference path="../pb_data/types.d.ts" />

// Live standen die Schreibregeln seit 2026-05-20 offen: jeder konnte ohne Anmeldung
// Rezepte ändern und löschen und sich selbst ein Konto anlegen.
migrate((app) => {
  const angemeldet = "@request.auth.id != \"\"";
  const recipes = app.findCollectionByNameOrId("recipes");
  recipes.createRule = angemeldet;
  recipes.updateRule = angemeldet;
  recipes.deleteRule = angemeldet;
  app.save(recipes);

  const users = app.findCollectionByNameOrId("users");
  users.createRule = null; // Konten legt nur die Verwaltung an
  app.save(users);
}, (app) => {
  // Absichtlich leer: Zurückrollen soll die Lücke nicht wieder öffnen.
});
