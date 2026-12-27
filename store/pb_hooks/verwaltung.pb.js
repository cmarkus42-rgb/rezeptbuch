/// <reference path="../pb_data/types.d.ts" />

// Für den Betreiber: Befehle (`pocketbase konto …`, siehe docs/betrieb.md) und Einstellungen aus der Umgebung.

$app.rootCmd.addCommand(new Command({
  use: "konto <anlegen|passwort|einladen|liste> [benutzername]",
  short: "Konten des Rezeptbuchs verwalten",
  run: (cmd, args) => { require(`${__hooks}/verwaltung.js`).konto(args); },
}));
$app.rootCmd.addCommand(new Command({
  use: "beispiele <laden|entfernen>",
  short: "Beispielrezepte und ein Menü",
  run: (cmd, args) => { require(`${__hooks}/verwaltung.js`).beispiele(args); },
}));
$app.rootCmd.addCommand(new Command({
  use: "warenkunde [datei]",
  short: "Katalog der Warenkunde einlesen",
  run: (cmd, args) => { require(`${__hooks}/verwaltung.js`).warenkunde(args); },
}));

$app.rootCmd.addCommand(new Command({
  use: "kochschule <laden|entfernen>",
  short: "Techniken und Grundrezepte",
  run: (cmd, args) => { require(`${__hooks}/verwaltung.js`).kochschule(args); },
}));
$app.rootCmd.addCommand(new Command({
  use: "sicherung <name.zip>",
  short: "Datenbank und Bilder jetzt sichern",
  run: (cmd, args) => { require(`${__hooks}/verwaltung.js`).sicherung(args); },
}));

onBootstrap((e) => {
  e.next();
  require(`${__hooks}/verwaltung.js`).einstellungen(e.app);
});

// LESEN=konto: Rezepte, Menüs und alles dazu sieht nur, wer angemeldet ist. Der Webserver fragt ohne X-Forwarded-For
// und prüft die Anmeldung selbst (ui/src/middleware.ts); alles andere kommt über Caddy, und Caddy setzt den Kopf immer.
const nurKonto = (e) => {
  if ($os.getenv("LESEN") === "konto" && !e.auth && e.requestInfo().headers["x_forwarded_for"]) throw new UnauthorizedError("Bitte anmelden.");
  e.next();
};
onRecordsListRequest(nurKonto, "recipes", "menues", "symbole");
onRecordViewRequest(nurKonto, "recipes", "menues", "symbole");
onRealtimeSubscribeRequest(nurKonto);

// Die Datenbank verwaltet man nur auf dem Rechner selbst oder durch einen Tunnel. Das Tor sperrt die Pfade; hier zählt, welche Sammlung
// gemeint ist: PocketBase nimmt sie auch über ihre Kennung an (pbc_…), und daran käme eine Pfadsperre vorbei.
routerUse((e) => {
  if (e.request.header.get("X-Forwarded-For")) {
    if (e.hasSuperuserAuth()) throw new NotFoundError();
    const m = /^\/api\/collections\/([^/]+)/i.exec(e.request.url.path);
    if (m) {
      let s = null;
      try { s = $app.findCachedCollectionByNameOrId(m[1]); } catch (_) { /* gibt es nicht: antwortet PocketBase */ }
      if (s && (s.system || m[1] !== s.name)) throw new NotFoundError(); // Kennung statt Name umginge auch die Bremse
    }
  }
  return e.next();
});
