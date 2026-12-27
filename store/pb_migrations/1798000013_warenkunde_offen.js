/// <reference path="../pb_data/types.d.ts" />

// Warenkunde und Techniken liest jeder, der auch die Rezepte lesen darf. Zitate sieht nur, wer angemeldet ist (pb_hooks/recherchen.pb.js).
migrate((app) => {
  const c = app.findCollectionByNameOrId("recherchen");
  c.listRule = c.viewRule = "@request.auth.id != \"\" || (art != \"gericht\" && stand = \"fertig\")";
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId("recherchen");
  c.listRule = c.viewRule = "@request.auth.id != \"\"";
  app.save(c);
});
