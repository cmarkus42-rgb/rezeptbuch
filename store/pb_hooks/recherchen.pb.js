/// <reference path="../pb_data/types.d.ts" />

// Recherchen schreibt nur der Dienst: Er spricht die Datenbank direkt an, alles von außen kommt über Caddy,
// und Caddy setzt X-Forwarded-For immer. So kann niemand geprüfte Aussagen von Hand überschreiben.
onRecordCreateRequest((e) => {
  if (!e.hasSuperuserAuth() && e.requestInfo().headers["x_forwarded_for"]) throw new ForbiddenError("Recherchen schreibt nur der Dienst.");
  e.next();
}, "recherchen");

onRecordUpdateRequest((e) => {
  if (!e.hasSuperuserAuth() && e.requestInfo().headers["x_forwarded_for"]) throw new ForbiddenError("Recherchen schreibt nur der Dienst.");
  e.next();
}, "recherchen");

// Die wörtlichen Zitate sind der Beleg für die Prüfung und fremder Text. Ohne Konto gehen nur Aussage und Quelle hinaus.
onRecordEnrich((e) => {
  if (!e.requestInfo.auth) {
    const x = JSON.parse(e.record.getString("ergebnis") || "null");
    if (x && x.aussagen) { for (const a of x.aussagen) delete a.zitat; e.record.set("ergebnis", x); }
  }
  e.next();
}, "recherchen");
