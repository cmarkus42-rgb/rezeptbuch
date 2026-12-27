// Ein Buch nur für den Kreis (LESEN=konto): Ohne Konto sieht man die Anmeldung, die Einladung und sonst nichts.
// Die Anmeldung liegt im Speicher des Browsers, nicht in einem Cookie. Darum schickt der Server zuerst eine
// Tür: Sie holt dieselbe Seite noch einmal, diesmal mit der Anmeldung. Ohne DOM und Netz, einzeln testbar.

/** Seiten ohne Inhalte aus dem Buch. Alles andere ist zu, auch was später dazukommt. */
const FREI = [/^\/ich\/?$/, /^\/einladung\/?$/, /^\/mcp\/?$/, /^\/oauth\//, /^\/\.well-known\//, /^\/robots\.txt$/, /^\/_astro\//, /^\/_image/];
export const frei = (pfad: string) => FREI.some((r) => r.test(pfad));

/** Holt die Seite mit Anmeldung und setzt sie an die Stelle der Tür. Ohne gültige Anmeldung geht es zu /ich. */
export const TUER = `<!doctype html><html lang="de"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="robots" content="noindex"><title>Rezeptbuch</title>
<style>body{margin:0;min-height:100vh;background:#f4ecdd;color:#2c1730;font:400 20px/1.45 system-ui,sans-serif}.dark body{background:#1f1226;color:#f8eefb}p{padding:40px 28px;margin:0;opacity:0;animation:da 0s 1.5s forwards}@keyframes da{to{opacity:1}}</style>
<script>(function(){var t=localStorage.getItem('theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')})()</script></head>
<body><p id="s" role="status">Einen Moment …</p><noscript><p style="opacity:1">Das Rezeptbuch braucht JavaScript.</p></noscript><script>(function(){
function raus(){location.replace('/ich?weiter='+encodeURIComponent(location.pathname))}
var t='';try{t=JSON.parse(localStorage.getItem('pocketbase_auth')||'{}').token||''}catch(e){}
if(!t){raus();return}
fetch(location.href,{headers:{Authorization:t,Accept:'text/html'},cache:'no-store'}).then(function(r){
if(r.status===401){localStorage.removeItem('pocketbase_auth');raus();return}
if(r.redirected){location.replace(r.url);return}
return r.text().then(function(h){document.open();document.write(h);document.close()})
}).catch(function(){document.getElementById('s').textContent='Das Rezeptbuch ist gerade nicht erreichbar. Lade die Seite gleich noch einmal.'})
})()</script></body></html>`;

/** Merkt sich kurz, welche Anmeldung gilt, damit nicht jede Anfrage die Datenbank fragt. */
export function pruefer(frage: (token: string) => Promise<boolean>, dauer = 60_000, jetzt = Date.now) {
  const gut = new Map<string, number>();
  return async (token: string | null): Promise<boolean> => {
    if (!token || token.length > 2000) return false;
    if ((gut.get(token) ?? 0) > jetzt()) return true;
    gut.delete(token);
    if (!(await frage(token))) return false;
    if (gut.size > 500) gut.clear();
    gut.set(token, jetzt() + dauer);
    return true;
  };
}
