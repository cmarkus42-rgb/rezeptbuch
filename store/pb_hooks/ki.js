// Zugänge für die eigene KI. Klartext verlässt diese Datei nur einmal, in der Antwort an den Webserver.
const MINUTE = 60 * 1000, TAG = 24 * 60 * MINUTE;
const CODE = 2 * MINUTE, ZUGANG = 60 * MINUTE, ERNEUERN = 180 * TAG, UEBERGANG = MINUTE;

const summe = (t) => $security.sha256(String(t));
const stempel = (nutzer) => summe(nutzer.tokenKey());
const finde = (app, feld, geheimnis) => app.findRecordsByFilter("ki_zugaenge", `${feld} = {:s}`, "", 1, 0, { s: summe(geheimnis) })[0] || null;

/** Diese Wege benutzt nur der Webserver auf demselben Rechner; was von außen kommt, trägt X-Forwarded-For. */
function nurIntern(e) {
  if (e.requestInfo().headers["x_forwarded_for"]) throw new NotFoundError();
}
/** Das Konto zum Zugang; null, wenn das Passwort inzwischen geändert wurde. */
function konto(app, z) {
  const nutzer = app.findRecordById("users", z.getString("nutzer"));
  return stempel(nutzer) === z.getString("stempel") ? nutzer : null;
}

function zusage(app, nutzer, d) {
  const code = $security.randomString(48), z = new Record(app.findCollectionByNameOrId("ki_zugaenge"));
  z.load({ nutzer: nutzer.id, name: d.name, client: d.client, ziel: d.ziel, challenge: d.challenge, stempel: stempel(nutzer), code: summe(code), code_bis: Date.now() + CODE });
  app.save(z);
  return { code };
}

/** Google verlangt, dass die Erneuerung gleich bleibt; sonst trennt Gemini die Verbindung.
 *  Damit fällt dort das Erkennen gestohlener Schlüssel weg; dafür verlängert sich die Frist nicht, nach ERNEUERN ist neue Zustimmung nötig. */
const bleibtGleich = (z) => z.getString("ziel").startsWith("https://oauth-redirect.googleusercontent.com/");

function stelleAus(app, z, bisher) {
  const gleich = !!bisher && bleibtGleich(z);
  const zugang = `rbz_${$security.randomString(48)}`, erneuern = gleich ? bisher : `rbe_${$security.randomString(48)}`, jetzt = Date.now();
  // Geht eine Antwort verloren oder läuft noch eine Anfrage, gilt das alte Paar eine Minute weiter
  z.load({ code: "", challenge: "", zugang_vorher: z.getString("zugang"), erneuern_vorher: z.getString("erneuern"), vorher_bis: jetzt + UEBERGANG,
    zugang: summe(zugang), zugang_bis: jetzt + ZUGANG, erneuern: summe(erneuern), erneuern_bis: gleich ? z.getFloat("erneuern_bis") : jetzt + ERNEUERN, zuletzt: new DateTime() });
  app.save(z);
  return { zugang, erneuern, sekunden: ZUGANG / 1000 };
}

/** Tauscht Code oder Erneuerung gegen ein neues Paar; null heißt invalid_grant. */
function tausche(app, d) {
  if (d.code) {
    const z = finde(app, "code", d.code);
    if (!z) return null;
    const gut = z.getFloat("code_bis") > Date.now() && z.getString("client") === d.client && z.getString("ziel") === d.ziel
      && $security.equal(String(d.challenge || ""), z.getString("challenge")) && konto(app, z); // challenge: S256 des Prüfworts, rechnet der Webserver
    if (gut) return stelleAus(app, z);
    app.delete(z); // ein Code hat nur einen Versuch
    return null;
  }
  if (!d.erneuern) return null;
  let z = finde(app, "erneuern", d.erneuern);
  if (!z) {
    z = finde(app, "erneuern_vorher", d.erneuern);
    if (!z || z.getString("client") !== d.client) return null;
    if (z.getFloat("vorher_bis") < Date.now()) { app.delete(z); return null; } // längst getauscht: vermutlich gestohlen
  }
  if (z.getString("client") !== d.client) return null;
  if (z.getFloat("erneuern_bis") < Date.now() || !konto(app, z)) { app.delete(z); return null; }
  return stelleAus(app, z, d.erneuern);
}

/** Zugang prüfen und dafür eine kurze Anmeldung als dieses Konto ausstellen; damit gelten alle Regeln der Datenbank. */
function ausweis(app, zugang) {
  if (!zugang) return null;
  let z = finde(app, "zugang", zugang), bis = z && z.getFloat("zugang_bis");
  if (!z) { z = finde(app, "zugang_vorher", zugang); bis = z && z.getFloat("vorher_bis"); }
  if (!z || bis < Date.now()) return null;
  const nutzer = konto(app, z);
  if (!nutzer) return null;
  if (Date.now() - new Date(z.getString("zuletzt").replace(" ", "T")).getTime() > 10 * MINUTE) { z.set("zuletzt", new DateTime()); app.save(z); }
  return { id: nutzer.id, name: nutzer.getString("name") || nutzer.getString("benutzername"), token: nutzer.newStaticAuthToken(2 * MINUTE * 1e6) }; // Nanosekunden
}

function raeumeAuf(app) {
  for (const z of app.findRecordsByFilter("ki_zugaenge", "(zugang = '' && code_bis < {:jetzt}) || (zugang != '' && erneuern_bis < {:jetzt})", "", 500, 0, { jetzt: Date.now() })) app.delete(z);
}

module.exports = { nurIntern, zusage, tausche, ausweis, raeumeAuf };
