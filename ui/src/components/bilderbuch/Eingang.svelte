<script lang="ts">
  import { onMount } from 'svelte';
  import { ICON } from '../../lib/bilderbuch/symbole.js';
  import { alsDatei, frage, speichere, type Antwort, type Entwurf } from '../../lib/bilderbuch/eingang';
  import { compressImage } from '../../lib/imageUtils';
  import { ausweis, pb } from '../../lib/pocketbase';
  import { koennen } from '../../lib/bilderbuch/koennen';
  import LoginButton from '../LoginButton.svelte';
  import RecipeForm from '../RecipeForm.svelte';
  import Diktat from './Diktat.svelte';
  import Knopf from './Knopf.svelte';
  import Recherche from './Recherche.svelte';
  import { titelTeile } from '../../lib/bilderbuch/rezept';

  const DOKUMENTE = '.pdf,.docx,.html,.htm,.txt,.md,.json,.jsonld,.zip,.paprikarecipes,.paprikarecipe,.cook,.mmf,.rk,.xml,.cookml,.csv';

  interface Foto { datei: File; vorschau: string }
  let angemeldet = false, bereit = false, stufe: 'eingabe' | 'liest' | 'durchsicht' | 'liste' = 'eingabe';
  let text = '', url = '', fotos: Foto[] = [], dokumente: File[] = [], titelbild = -1;
  let fehler = '', vorhanden: string | null = null, zieht = false;
  let entwurf: Entwurf | null = null, bild: File | null = null, sekunden = 0, takt: ReturnType<typeof setInterval>;
  let liste: { e: Entwurf; an: boolean; da: boolean; stand: '' | 'laeuft' | 'fertig' | 'fehler' }[] = [], uebersprungen = 0, uebernimmt = false;
  let lesezeichen = '', gesprochen = false, rechercheOffen = false;

  /** Frei erzähltes Rezept: gleich weiter zum Zerlegen. Kommt es zu etwas dazu, entscheidet man selbst. */
  function erzaehlt(neu: string) {
    const allein = nichtsDa();
    text = text.trim() ? `${text.trim()} ${neu}` : neu; gesprochen = true;
    if (allein) void lies();
  }

  const nichtsDa = () => !text.trim() && !fotos.length && !dokumente.length;
  $: leer = (text, fotos, dokumente, nichtsDa());
  $: link = /^https?:\/\/\S+$/.test(text.trim());
  // Nur ein Name, kein Rezept: Dann lässt sich dazu erst einmal nachschlagen
  $: name = !link && !fotos.length && !dokumente.length && /^[^\n]{3,60}$/.test(text.trim()) ? text.trim() : '';
  $: gewaehlt = liste.filter((z) => z.an && z.stand !== 'fertig').length;
  $: unleserlich = !!entwurf && JSON.stringify(entwurf).includes('[unleserlich]');

  onMount(() => {
    const pruefe = () => (angemeldet = pb.authStore.isValid);
    pruefe(); bereit = true;
    const ab = pb.authStore.onChange(pruefe);
    lesezeichen = `javascript:(()=>{const l=[...document.querySelectorAll('script[type="application/ld+json"]')].map(s=>{try{return JSON.parse(s.textContent)}catch(e){}}).filter(x=>x&&JSON.stringify(x).includes('Recipe'));open('${location.origin}/rezept/neu#'+encodeURIComponent(JSON.stringify({url:location.href.split('#')[0],text:l.length?JSON.stringify(l):document.body.innerText.slice(0,30000)})))})()`;
    // Aus dem Teilen-Menü (?url=&text=) oder vom Lesezeichen (#…)
    const p = new URLSearchParams(location.search);
    const geteilt = [p.get('url'), p.get('text'), p.get('title')].filter(Boolean).join('\n');
    if (geteilt) text = geteilt.match(/https?:\/\/\S+/)?.[0] ?? geteilt;
    if (location.hash.length > 1) {
      try { const d = JSON.parse(decodeURIComponent(location.hash.slice(1))); text = String(d.text ?? ''); url = /^https?:/.test(d.url) ? d.url : ''; } catch { /* kein Lesezeichen */ }
    }
    if (geteilt || location.hash.length > 1) { history.replaceState(null, '', '/rezept/neu'); if (angemeldet && text.trim()) void lies(); }
    return () => { ab(); clearInterval(takt); };
  });

  async function nimm(dateien: Iterable<File>) {
    fehler = '';
    for (const d of dateien) {
      if (d.type.startsWith('image/') || /\.(heic|heif)$/i.test(d.name)) {
        // Verkleinert den Upload; Formate, die der Browser nicht kennt (HEIC), gehen unverändert an den Dienst
        const datei = await compressImage(d, { maxSize: 2600, quality: 0.88 }).catch(() => d);
        fotos = [...fotos, { datei, vorschau: URL.createObjectURL(datei) }];
      } else dokumente = [...dokumente, d];
    }
  }
  const waehle = (e: Event) => { const i = e.currentTarget as HTMLInputElement; void nimm([...(i.files ?? [])]); i.value = ''; };
  const einfuegen = (e: ClipboardEvent) => { if (e.clipboardData?.files.length) { e.preventDefault(); void nimm(e.clipboardData.files); } };
  function ablegen(e: DragEvent) {
    zieht = false;
    if (e.dataTransfer?.files.length) void nimm(e.dataTransfer.files); else text = e.dataTransfer?.getData('text') || text;
  }
  function weg(i: number) {
    URL.revokeObjectURL(fotos[i].vorschau);
    fotos = fotos.filter((_, n) => n !== i);
    titelbild = titelbild === i ? -1 : titelbild > i ? titelbild - 1 : titelbild;
  }

  async function lies() {
    if (nichtsDa()) return; // nicht leer: das zieht erst nach, wenn der Text eben erst gesetzt wurde
    fehler = ''; vorhanden = null; stufe = 'liest'; sekunden = 0;
    takt = setInterval(() => sekunden++, 1000);
    try {
      const form = new FormData();
      // Das Titelbild zeigt das Gericht und muss nicht gelesen werden, außer es ist das einzige Foto
      const zuLesen = fotos.filter((_, i) => i !== titelbild || fotos.length === 1);
      for (const f of [...zuLesen.map((f) => f.datei), ...dokumente]) form.append('dateien', f, f.name);
      form.append('text', text); form.append('url', url); form.append('gesprochen', String(gesprochen && !!text.trim()));
      const a = await frage<Antwort>('entwurf', form);
      if (a.vorhanden) { vorhanden = a.vorhanden; stufe = 'eingabe'; return; }
      if (a.rezepte.length > 1) { await zeigeListe(a); return; }
      entwurf = a.rezepte[0];
      if (titelbild < 0 && a.ohne_text.length) titelbild = fotos.indexOf(zuLesen[a.ohne_text[0]]);
      bild = titelbild >= 0 ? fotos[titelbild].datei : entwurf.bild_daten ? await alsDatei(entwurf.bild_daten) : null;
      stufe = 'durchsicht'; scrollTo(0, 0);
    } catch (e) {
      fehler = e instanceof Error ? e.message : 'Das hat nicht geklappt.'; stufe = 'eingabe';
    } finally {
      clearInterval(takt);
    }
  }
  /** Mit Anmeldung geholt: Ein Buch nur für den Kreis gibt den Export sonst nicht heraus. */
  async function mitnehmen() {
    fehler = '';
    const r = await fetch('/rezeptbuch.json', { headers: ausweis() }).catch(() => null);
    if (!r?.ok) { fehler = 'Die Sammlung ist gerade nicht erreichbar. Bitte noch einmal versuchen.'; return; }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(await r.blob()), download: `rezeptbuch-${new Date().toISOString().slice(0, 10)}.json` });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  }
  const vonHand = () => { entwurf = null; bild = null; stufe = 'durchsicht'; };

  async function zeigeListe(a: Antwort) {
    const da = await pb.collection('recipes').getFullList<{ titel: string; quell_url: string }>({ fields: 'titel,quell_url', requestKey: null });
    const bekannt = new Set(da.flatMap((r) => [r.titel.toLowerCase(), r.quell_url]).filter(Boolean));
    liste = a.rezepte.map((e) => { const schon = bekannt.has(e.titel.toLowerCase()) || (!!e.quell_url && bekannt.has(e.quell_url)); return { e, an: !schon, da: schon, stand: '' }; });
    uebersprungen = a.uebersprungen; stufe = 'liste';
  }
  async function uebernimm() {
    uebernimmt = true;
    for (const z of liste) {
      if (!uebernimmt) break;
      if (!z.an || z.stand === 'fertig') continue;
      z.stand = 'laeuft'; liste = liste;
      try { await speichere(await frage<Entwurf>('veredeln', z.e)); z.stand = 'fertig'; } catch { z.stand = 'fehler'; }
      liste = liste;
    }
    uebernimmt = false;
  }
</script>

<svelte:window on:paste={(e) => stufe === 'eingabe' && einfuegen(e)} on:beforeunload={(e) => { if (uebernimmt) e.preventDefault(); }} />

{#if rechercheOffen && name}<Recherche gericht={titelTeile(name)[0]} on:zu={() => (rechercheOffen = false)} />{/if}
<div class="e-seite">
  <header class="e-oben">
    <Knopf icon="zurueck" name="Alle Rezepte" href="/" />
    <h1>{stufe === 'durchsicht' && entwurf ? 'Stimmt alles?' : stufe === 'liste' ? `${liste.length} Rezepte gefunden` : 'Neues Rezept'}</h1><span class="luft"></span><Knopf icon="frage" name="Erklärungen" class="hilfe-kn" />
  </header>

  {#if !bereit}
    <p class="leer">Einen Moment …</p>
  {:else if !angemeldet}
    <div class="leer"><p>Melde dich an, um Rezepte einzutragen.</p><LoginButton /></div>
  {:else if stufe === 'eingabe'}
    <form class="e-feld" class:zieht on:submit|preventDefault={lies} on:dragover|preventDefault={() => (zieht = true)} on:dragleave={() => (zieht = false)} on:drop|preventDefault={ablegen}>
      <textarea bind:value={text} rows={text.length > 120 ? 9 : 3} placeholder={!$koennen.ki ? 'Link zu einer Rezeptseite einfügen' : $koennen.diktat ? 'Link einfügen, Rezept hineinkopieren oder einfach erzählen' : 'Link einfügen oder Rezept hineinkopieren'} aria-label="Link oder Text des Rezepts" on:input={() => { if (!text.trim()) gesprochen = false; }} on:keydown={(e) => { if (e.key === 'Enter' && link) { e.preventDefault(); void lies(); } }}></textarea>
      {#if fotos.length || dokumente.length}
        <ul class="e-fotos">
          {#each fotos as f, i (f.vorschau)}
            <li class:titel={titelbild === i}>
              <img src={f.vorschau} alt="Foto {i + 1}" />
              <Knopf icon="zu" name="Foto entfernen" class="klein e-weg" on:click={() => weg(i)} />
              <button type="button" class="tag" class:an={titelbild === i} aria-pressed={titelbild === i} on:click={() => (titelbild = titelbild === i ? -1 : i)}>Titelbild</button>
            </li>
          {/each}
          {#each dokumente as d, i (d)}
            <li class="e-datei"><span>{d.name}</span><Knopf icon="zu" name="Datei entfernen" class="klein e-weg" on:click={() => (dokumente = dokumente.filter((_, n) => n !== i))} /></li>
          {/each}
        </ul>
      {/if}
      <div class="e-wege">
        {#if $koennen.ki}<label class="e-weg-kn nurhand"><input type="file" accept="image/*" capture="environment" on:change={waehle} /><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.foto} /></svg>Kamera</label>
        <label class="e-weg-kn"><input type="file" accept="image/*,.heic,.heif" multiple on:change={waehle} /><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.bilder} /></svg>Fotos</label>{/if}
        <label class="e-weg-kn"><input type="file" accept={DOKUMENTE} multiple on:change={waehle} /><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.datei} /></svg>Datei</label>
        <Diktat art="rezept" name="Rezept erzählen" on:text={(e) => erzaehlt(e.detail)} />
      </div>
      {#if fotos.length > 1}<p class="e-hinweis">Alle Fotos werden zusammen ein Rezept. Zeigt eines nur das Gericht, nimm es als Titelbild.</p>{/if}
      {#if fehler}<p class="n-fehler" role="alert">{fehler}</p>{/if}
      {#if vorhanden}<p class="e-hinweis" role="alert">Dieses Rezept ist schon im Buch. <a href="/rezept/{vorhanden}">Rezept öffnen</a></p>{/if}
      {#if name}<button type="button" class="text-kn f-nach" aria-haspopup="dialog" on:click={() => (rechercheOffen = true)}><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.birne} /></svg>Raffinessen zu „{name}“ nachschlagen</button>{/if}
      <div class="n-los"><button type="submit" class="text-kn haupt" disabled={leer}>Rezept lesen</button><button type="button" class="text-kn" on:click={vonHand}>Von Hand eintragen</button></div>
    </form>
    <details class="e-mehr">
      <summary>Was kann ich hier hineingeben?</summary>
      <dl>
        <dt>Links</dt><dd>Rezeptseiten, YouTube-Videos mit Untertiteln, öffentliche Instagram-Beiträge.</dd>
        {#if !$koennen.ki}<dt>Ohne KI</dt><dd>In diesem Rezeptbuch ist keine KI eingerichtet. Freien Text, Fotos, Videos und Seiten ohne ausgezeichnetes Rezept kann es deshalb nicht lesen.</dd>{/if}
        <dt>Fotos</dt><dd>Kochbuchseiten, Zeitungsausschnitte, handgeschriebene Karten, Bildschirmfotos. Bis zu sechs für ein Rezept.</dd>
        <dt>Dateien</dt><dd>PDF, Word, gespeicherte Webseiten und Text.</dd>
        <dt>Andere Rezept-Apps</dt><dd>Sicherungen aus Paprika, Mealie, Tandoor und Nextcloud Kochbuch, auch viele Rezepte auf einmal.</dd>
        <dt class="nurmaus">Seiten, die sich sperren</dt><dd class="nurmaus">Zieh <a href={lesezeichen} on:click|preventDefault>Ins Rezeptbuch</a> in die Lesezeichenleiste. Auf der Rezeptseite angeklickt, bringt es das Rezept hierher.</dd>
        <dt>Mitnehmen</dt><dd><a href="/rezeptbuch.json" download on:click|preventDefault={mitnehmen}>Alle Rezepte herunterladen</a>, lesbar für andere Rezept-Apps.</dd>
      </dl>
    </details>
  {:else if stufe === 'liest'}
    <div class="e-liest" role="status">
      {#if fotos.length}<div class="e-stapel">{#each fotos as f}<img src={f.vorschau} alt="" />{/each}</div>{/if}
      <p>{fotos.length ? 'Ich lese die Fotos' : link ? 'Ich lese die Seite' : 'Ich lese das Rezept'}, {sekunden} s</p>
    </div>
  {:else if stufe === 'liste'}
    <p class="e-hinweis">Beim Übernehmen bekommt jedes Rezept Tags, deutsche Texte und europäische Maße. Lass die Seite so lange offen.{#if uebersprungen} {uebersprungen} {uebersprungen === 1 ? 'Datei' : 'Dateien'} darin waren kein Rezept.{/if}</p>
    <ul class="e-liste">
      {#each liste as z}
        <li class={z.stand}>
          <label><input type="checkbox" bind:checked={z.an} disabled={uebernimmt || z.stand === 'fertig'} />{#if z.e.bild_daten}<img src={z.e.bild_daten} alt="" />{/if}<span><b>{z.e.titel}</b><small>{z.stand === 'laeuft' ? 'Wird übernommen …' : z.stand === 'fertig' ? 'Im Buch' : z.stand === 'fehler' ? 'Hat nicht geklappt' : z.da ? 'Schon im Buch' : `${z.e.zutaten.length} Zutaten, ${z.e.schritte.length} Schritte`}</small></span></label>
        </li>
      {/each}
    </ul>
    <div class="n-los e-unten">
      {#if uebernimmt}<button type="button" class="text-kn" on:click={() => (uebernimmt = false)}>Nach diesem anhalten</button>
      {:else}<button type="button" class="text-kn haupt" disabled={!gewaehlt} on:click={uebernimm}>{gewaehlt} {gewaehlt === 1 ? 'Rezept' : 'Rezepte'} übernehmen</button><a class="text-kn" href="/">Zur Sammlung</a>{/if}
    </div>
  {:else}
    {#if entwurf}
      <p class="e-hinweis">Vergleiche kurz mit dem Original, vor allem die Mengen. Gespeichert wird erst unten.{#if unleserlich} <b>Einige Stellen waren nicht lesbar, sie sind mit [unleserlich] markiert.</b>{/if}</p>
      {#if fotos.length}<ul class="e-fotos">{#each fotos as f, i}<li><a href={f.vorschau} target="_blank" rel="noopener"><img src={f.vorschau} alt="Foto {i + 1} groß ansehen" /></a></li>{/each}</ul>{/if}
    {/if}
    <RecipeForm mode="create" vorlage={entwurf} titelbild={bild} />
  {/if}
</div>
