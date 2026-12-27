/// <reference path="../pb_data/types.d.ts" />

// Notizen zu Rezepten: privat sieht sie nur, wer sie geschrieben hat, geteilte alle Angemeldeten.
migrate((app) => {
  const eigene = "autor = @request.auth.id";
  app.save(new Collection({
    name: "notizen",
    type: "base",
    fields: [
      { name: "rezept", type: "relation", required: true, collectionId: app.findCollectionByNameOrId("recipes").id, maxSelect: 1, cascadeDelete: true },
      { name: "autor", type: "relation", required: true, collectionId: app.findCollectionByNameOrId("users").id, maxSelect: 1, cascadeDelete: true },
      { name: "text", type: "text", required: true, max: 5000 },
      { name: "geteilt", type: "bool" },
      { name: "created", type: "autodate", onCreate: true },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
    indexes: ["CREATE INDEX idx_notizen_rezept ON notizen (rezept)"],
    listRule: `@request.auth.id != "" && (${eigene} || geteilt = true)`,
    viewRule: `@request.auth.id != "" && (${eigene} || geteilt = true)`,
    createRule: `@request.auth.id != "" && ${eigene}`,
    updateRule: `${eigene} && (@request.body.autor:isset = false || @request.body.autor = @request.auth.id)`,
    deleteRule: eigene,
  }));

  // Damit an geteilten Notizen ein Name steht. E-Mail-Adressen bleiben verborgen (emailVisibility).
  const users = app.findCollectionByNameOrId("users");
  users.viewRule = "@request.auth.id != \"\"";
  app.save(users);
}, (app) => {
  app.delete(app.findCollectionByNameOrId("notizen"));
  const users = app.findCollectionByNameOrId("users");
  users.viewRule = "id = @request.auth.id";
  app.save(users);
});
