/// <reference path="../pb_data/types.d.ts" />

// Konten nur mit Einladungslink, mit Benutzername und Passwort, ohne Mailadresse.
// Die id der Einladung ist das Geheimnis im Link. Einmal gültig: dafür sorgt der eindeutige Index auf users.einladung.
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  app.save(new Collection({
    name: "einladungen", type: "base",
    listRule: "@request.auth.id != \"\" && von = @request.auth.id",
    viewRule: "", // wer die id kennt, hat den Link
    createRule: "@request.auth.id != \"\" && von = @request.auth.id",
    updateRule: null,
    deleteRule: "@request.auth.id != \"\" && von = @request.auth.id",
    fields: [
      { name: "von", type: "relation", required: true, collectionId: users.id, maxSelect: 1, cascadeDelete: true },
      { name: "name", type: "text", max: 60 }, // wer einlädt, für die Begrüßung
      { name: "ablauf", type: "date", required: true },
      { name: "created", type: "autodate", onCreate: true },
    ],
  }));
  const einladungen = app.findCollectionByNameOrId("einladungen");
  users.fields.add(new TextField({ name: "benutzername", max: 30, pattern: "^[a-z0-9äöüß][a-z0-9äöüß._-]{1,29}$" }));
  users.fields.add(new RelationField({ name: "einladung", collectionId: einladungen.id, maxSelect: 1, cascadeDelete: false }));
  users.fields.getByName("email").required = false;
  users.indexes = [
    ...users.indexes,
    "CREATE UNIQUE INDEX idx_users_benutzername ON users (benutzername) WHERE benutzername != ''",
    "CREATE UNIQUE INDEX idx_users_einladung ON users (einladung) WHERE einladung != ''",
  ];
  users.passwordAuth.identityFields = ["benutzername", "email"]; // Mail nur noch für die alten Konten
  users.createRule = "einladung != \"\" && einladung.ablauf > @now && benutzername != \"\" && @request.body.email:isset = false";
  users.updateRule = "id = @request.auth.id && @request.body.einladung:isset = false";
  app.save(users);
}, (app) => {
  const users = app.findCollectionByNameOrId("users");
  users.createRule = null;
  users.updateRule = "id = @request.auth.id";
  users.passwordAuth.identityFields = ["email"];
  users.indexes = users.indexes.filter((i) => !/idx_users_(benutzername|einladung)/.test(i));
  users.fields.removeByName("benutzername");
  users.fields.removeByName("einladung");
  app.save(users);
  app.delete(app.findCollectionByNameOrId("einladungen"));
});
