/// <reference path="../pb_data/types.d.ts" />

// Eigene KI verbinden: Diese drei Wege ruft nur der Webserver auf (ui/src/lib/ki). Caddy leitet /api/ki nicht hierher.

routerAdd("POST", "/api/ki/zusage", (e) => {
  const ki = require(`${__hooks}/ki.js`);
  ki.nurIntern(e);
  return e.json(200, ki.zusage(e.app, e.auth, e.requestInfo().body));
}, $apis.requireAuth("users"));

routerAdd("POST", "/api/ki/token", (e) => {
  const ki = require(`${__hooks}/ki.js`);
  ki.nurIntern(e);
  let paar = null;
  e.app.runInTransaction((tx) => { paar = ki.tausche(tx, e.requestInfo().body); });
  return paar ? e.json(200, paar) : e.json(400, { fehler: "invalid_grant" });
});

routerAdd("POST", "/api/ki/ausweis", (e) => {
  const ki = require(`${__hooks}/ki.js`);
  ki.nurIntern(e);
  const wer = ki.ausweis(e.app, e.requestInfo().body.zugang);
  return wer ? e.json(200, wer) : e.json(401, {});
});

cronAdd("ki_aufraeumen", "17 4 * * *", () => { require(`${__hooks}/ki.js`).raeumeAuf($app); });
