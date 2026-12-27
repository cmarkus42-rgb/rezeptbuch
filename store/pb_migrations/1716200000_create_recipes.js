/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const collection = new Collection({
    name: "recipes",
    type: "base",
    fields: [
      {
        name: "titel",
        type: "text",
        required: true,
      },
      {
        name: "bild",
        type: "file",
        required: false,
        maxSelect: 1,
        maxSize: 10485760,
        mimeTypes: ["image/jpeg", "image/png", "image/webp", "image/gif"],
        thumbs: ["400x300", "800x600"],
      },
      {
        name: "zutaten",
        type: "json",
        required: true,
        maxSize: 2000000,
      },
      {
        name: "schritte",
        type: "json",
        required: true,
        maxSize: 2000000,
      },
      {
        name: "tags",
        type: "json",
        required: false,
        maxSize: 2000000,
      },
      {
        name: "quell_url",
        type: "url",
        required: false,
      },
      {
        name: "quell_typ",
        type: "select",
        required: false,
        maxSelect: 1,
        values: ["url", "screenshot", "paste"],
      },
      {
        name: "kalorien",
        type: "number",
        required: false,
      },
      {
        name: "sprache_quelle",
        type: "text",
        required: false,
      },
      {
        name: "portionen",
        type: "number",
        required: false,
      },
    ],
    indexes: [
      "CREATE UNIQUE INDEX IF NOT EXISTS `idx_recipes_quell_url` ON `recipes` (`quell_url`) WHERE `quell_url` != ''",
    ],
    listRule: "",
    viewRule: "",
    createRule: "@request.auth.id != \"\"",
    updateRule: "@request.auth.id != \"\"",
    deleteRule: "@request.auth.id != \"\"",
  });

  app.save(collection);
}, (app) => {
  const collection = app.findCollectionByNameOrId("recipes");
  app.delete(collection);
});
