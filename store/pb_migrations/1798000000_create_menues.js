/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const collection = new Collection({
    name: "menues",
    type: "base",
    fields: [
      { name: "titel", type: "text", required: true },
      { name: "personen", type: "number", required: true, onlyInt: true, min: 1 },
      // [{ gang: "Vorspeise", rezept: "<Kennung aus recipes>" }]
      { name: "gaenge", type: "json", required: true, maxSize: 200000 },
      { name: "notizen", type: "text", required: false, max: 20000 },
    ],
    listRule: "",
    viewRule: "",
    createRule: "@request.auth.id != \"\"",
    updateRule: "@request.auth.id != \"\"",
    deleteRule: "@request.auth.id != \"\"",
  });

  app.save(collection);
}, (app) => {
  app.delete(app.findCollectionByNameOrId("menues"));
});
