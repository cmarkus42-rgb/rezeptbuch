/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const collection = app.findCollectionByNameOrId("recipes");

  // find quell_typ field and add "manual" to values
  const field = collection.fields.getByName("quell_typ");
  if (field && !field.values.includes("manual")) {
    field.values.push("manual");
  }

  return app.save(collection);
}, (app) => {
  const collection = app.findCollectionByNameOrId("recipes");

  // remove "manual" from quell_typ values
  const field = collection.fields.getByName("quell_typ");
  if (field) {
    field.values = field.values.filter((v) => v !== "manual");
  }

  return app.save(collection);
});
