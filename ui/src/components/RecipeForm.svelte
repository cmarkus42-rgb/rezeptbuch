<script lang="ts">
  import { onMount } from 'svelte';
  import { pb, getImageUrl } from '../lib/pocketbase';
  import type { Recipe, Ingredient } from '../lib/pocketbase';
  import { extractImageFromEvent, compressImage } from '../lib/imageUtils';
  import type { Entwurf } from '../lib/bilderbuch/eingang';
  import { ICON } from '../lib/bilderbuch/symbole.js';
  import { KAPITEL } from '../lib/bilderbuch/schule';
  import { tagName } from '../lib/bilderbuch/tags';
  import { letzteFassung, mitStand, ueberholt, werWar } from '../lib/bilderbuch/fassungen';
  import Diktat from './bilderbuch/Diktat.svelte';
  import Knopf from './bilderbuch/Knopf.svelte';
  import Recherche from './bilderbuch/Recherche.svelte';
  import LoginButton from './LoginButton.svelte';
  import { OHNE_BILD, bildVon, norm, svg, titelTeile, type Bilder } from '../lib/bilderbuch/rezept';
  import { frageBilder, ladeBilder, wuenscheBild } from '../lib/bilderbuch/woerterbuch';
  import tagset from '../../../store/tagset.json';

  export let mode: 'create' | 'edit' = 'create';
  export let recipe: Recipe | null = null;
  /** Gelesener Entwurf zum Durchsehen (nur beim Anlegen). */
  export let vorlage: Entwurf | null = null;
  export let titelbild: File | null = null;

  const start = recipe ?? vorlage;

  const TAG_SET: string[] = Object.values(tagset).flat().sort((a, b) => a.localeCompare(b, 'de'));

  // --- Form state ---
  let eingeloggt = false, rechercheOffen = false;
  let titel = start?.titel ?? '';
  let kalorien: number | '' = start?.kalorien || ''; // die Datenbank liefert 0, wenn nichts angegeben ist
  let portionen: number | '' = start?.portionen || '';

  // Zutaten
  type ZeilenZutat = { menge: string; einheit: string; zutat: string; rohtext: string };
  let zutatenZeilen: ZeilenZutat[] = start?.zutaten.length
    ? start.zutaten.map((z) => ({
        menge: z.menge ?? '',
        einheit: z.einheit ?? '',
        zutat: z.zutat,
        rohtext: z.rohtext,
      }))
    : [{ menge: '', einheit: '', zutat: '', rohtext: '' }];

  // Schritte
  let schritte: string[] = start?.schritte.length ? [...start.schritte] : [''];

  // Tags
  let selectedTags: string[] = start?.tags ? [...start.tags] : [];
  let tagInput = '';
  let tagVorschlaege: string[] = [];

  // Sammlung oder Kochschule
  let kapitel = recipe?.kapitel ?? '', grund = !!kapitel;

  // Bild
  let bildDatei: File | null = null;
  let bildName = '';
  let bildVorschau: string | null = null;
  let bildVorschauIsObjectURL = false;
  let bildEntfernt = false;
  let dragOver = false;

  // Status
  type Status = 'idle' | 'speichern' | 'fehler';
  let status: Status = 'idle';
  let fehlermeldung = '';

  onMount(() => {
    eingeloggt = pb.authStore.isValid;
    pb.authStore.onChange(() => {
      eingeloggt = pb.authStore.isValid;
    });
    if (titelbild) void setBild(titelbild);
    if (start?.zutaten?.length) void ladeBilder(start.zutaten).then((b) => { bilder = { ...b, ...bilder }; void bilderSuchen(); });
    if (mode === 'edit' && recipe?.bild) {
      bildVorschau = getImageUrl(recipe, null);
      bildVorschauIsObjectURL = false;
    }
  });

  // --- Bilder zu den Zutaten ---
  // Beim Tippen raten die Wortregeln, beim Verlassen des Feldes ordnet das Sprachmodell zu (auch mit Tippfehlern).
  let bilder: Bilder = {};
  let gewuenscht: Record<string, boolean> = {};
  let sucht: Record<string, boolean> = {};
  let bildFehler = '';

  async function bilderSuchen() {
    const texte = [...new Set(zutatenZeilen.map((z) => norm(z.zutat)))].filter((t) => t && !(t in bilder) && !sucht[t]);
    if (!texte.length || !pb.authStore.isValid) return;
    for (const t of texte) sucht[t] = true;
    try {
      const neu = await frageBilder(texte); // erst warten, dann mischen: mehrere Anfragen laufen nebeneinander
      bilder = { ...bilder, ...neu };
    } catch {
      // Ohne Modell bleibt die Vorschau der Wortregeln; der Wächter holt die Zuordnung nach
    } finally {
      for (const t of texte) delete sucht[t];
      sucht = sucht;
    }
  }

  async function symbolAnfordern(zutat: string) {
    const t = norm(zutat);
    bildFehler = '';
    try {
      await wuenscheBild(t);
      gewuenscht = { ...gewuenscht, [t]: true };
    } catch {
      bildFehler = `Die Anfrage für „${zutat.trim()}“ ging nicht durch. Bitte noch einmal versuchen.`;
    }
  }

  // --- Zutaten-Logik ---
  function zutatHinzufuegen() {
    zutatenZeilen = [...zutatenZeilen, { menge: '', einheit: '', zutat: '', rohtext: '' }];
  }

  function zutatEntfernen(i: number) {
    zutatenZeilen = zutatenZeilen.filter((_, idx) => idx !== i);
    if (zutatenZeilen.length === 0) zutatenZeilen = [{ menge: '', einheit: '', zutat: '', rohtext: '' }];
  }

  function zutatHoch(i: number) {
    if (i === 0) return;
    const neu = [...zutatenZeilen];
    [neu[i - 1], neu[i]] = [neu[i], neu[i - 1]];
    zutatenZeilen = neu;
  }

  function zutatRunter(i: number) {
    if (i >= zutatenZeilen.length - 1) return;
    const neu = [...zutatenZeilen];
    [neu[i], neu[i + 1]] = [neu[i + 1], neu[i]];
    zutatenZeilen = neu;
  }

  // Nährwerte rechnen beim Tippen mit; der Katalog lädt erst hier, das Rezept selbst braucht ihn nicht
  let rechne: typeof import('../lib/bilderbuch/naehrwerte') | null = null;
  onMount(() => { void import('../lib/bilderbuch/naehrwerte').then((m) => (rechne = m)); });
  $: geschaetzt = rechne ? rechne.rundeKcal(rechne.naehrwerte({ portionen: Number(portionen) || null, zutaten: zutatenZeilen, schritte }, bilder)?.je.kcal ?? 0) : 0;

  // --- Schritte-Logik ---
  // Neu eingesprochen: Der Text wird ersetzt, der alte bleibt zum Zurückholen, bis etwas verschoben wird
  let vorher: Record<number, string> = {};
  function neuGesprochen(i: number, neu: string) { if (schritte[i].trim()) vorher = { ...vorher, [i]: schritte[i] }; schritte[i] = neu; }
  function holeZurueck(i: number) { schritte[i] = vorher[i]; const { [i]: _, ...rest } = vorher; vorher = rest; }
  function schrittHinzufuegen() {
    schritte = [...schritte, ''];
  }

  function schrittEntfernen(i: number) {
    vorher = {};
    schritte = schritte.filter((_, idx) => idx !== i);
    if (schritte.length === 0) schritte = [''];
  }

  function schrittHoch(i: number) {
    vorher = {};
    if (i === 0) return;
    const neu = [...schritte];
    [neu[i - 1], neu[i]] = [neu[i], neu[i - 1]];
    schritte = neu;
  }

  function schrittRunter(i: number) {
    vorher = {};
    if (i >= schritte.length - 1) return;
    const neu = [...schritte];
    [neu[i], neu[i + 1]] = [neu[i + 1], neu[i]];
    schritte = neu;
  }

  // --- Tag-Logik ---
  function tagInputChanged() {
    const q = tagInput.trim().toLowerCase();
    if (!q) {
      tagVorschlaege = [];
      return;
    }
    tagVorschlaege = TAG_SET.filter(
      (t) => (t.includes(q) || tagName(t).toLowerCase().includes(q)) && !selectedTags.includes(t)
    ).slice(0, 8);
  }

  function tagWaehlen(tag: string) {
    if (!selectedTags.includes(tag)) selectedTags = [...selectedTags, tag];
    tagInput = '';
    tagVorschlaege = [];
  }

  function tagEntfernen(tag: string) {
    selectedTags = selectedTags.filter((t) => t !== tag);
  }

  function tagKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (tagVorschlaege.length > 0) {
        tagWaehlen(tagVorschlaege[0]);
      } else {
        tagInput = '';
      }
    } else if (e.key === 'Escape') {
      tagVorschlaege = [];
    }
  }

  // --- Bild ---
  async function setBild(file: File) {
    if (bildVorschauIsObjectURL && bildVorschau) {
      URL.revokeObjectURL(bildVorschau);
    }
    const compressed = await compressImage(file);
    bildDatei = compressed;
    bildName = compressed.name;
    bildVorschau = URL.createObjectURL(compressed);
    bildVorschauIsObjectURL = true;
    bildEntfernt = false;
  }

  async function handleBild(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) await setBild(file);
  }

  async function handlePaste(e: ClipboardEvent) {
    const file = extractImageFromEvent(e);
    if (file) {
      e.preventDefault();
      await setBild(file);
    }
  }

  async function handleDrop(e: DragEvent) {
    e.preventDefault();
    dragOver = false;
    const file = extractImageFromEvent(e);
    if (file) await setBild(file);
  }

  function handleDragOver(e: DragEvent) {
    e.preventDefault();
    dragOver = true;
  }

  function handleDragLeave() {
    dragOver = false;
  }

  function bildEntfernen() {
    if (bildVorschauIsObjectURL && bildVorschau) {
      URL.revokeObjectURL(bildVorschau);
    }
    bildDatei = null;
    bildName = '';
    bildVorschau = null;
    bildVorschauIsObjectURL = false;
    bildEntfernt = true;
  }

  // --- Submit ---
  /** Holt eine Meldung ins Bild; auf dem Handy steht sie sonst unter dem Rand. */
  const insBild = (el: HTMLElement) => el.scrollIntoView({ block: 'center' });
  let stand = recipe?.updated ?? '', dazwischen = ''; // dazwischen: Wer gespeichert hat, während man selbst schrieb
  async function trotzdem() {
    try { stand = (await pb.collection('recipes').getOne<Recipe>(recipe!.id, { requestKey: null })).updated; dazwischen = ''; await absenden(); }
    catch { status = 'fehler'; fehlermeldung = 'Das Rezept ist noch nicht gespeichert. Bitte noch einmal versuchen.'; }
  }
  async function absenden() {
    if (!titel.trim()) {
      status = 'fehler';
      fehlermeldung = 'Bitte einen Titel eingeben.';
      return;
    }
    if (grund && !kapitel) {
      status = 'fehler';
      fehlermeldung = 'In welches Kapitel der Kochschule gehört das Grundrezept?';
      return;
    }

    status = 'speichern';
    fehlermeldung = '';

    try {
      const zutatenPayload: Ingredient[] = zutatenZeilen
        .filter((z) => z.zutat.trim() || z.rohtext.trim())
        .map((z) => ({
          menge: z.menge.trim() || null,
          einheit: z.einheit.trim() || null,
          zutat: z.zutat.trim(),
          rohtext: z.rohtext.trim() || [z.menge, z.einheit, z.zutat].map((t) => t.trim()).filter(Boolean).join(' '),
        }));

      const schrittePayload = schritte.filter((s) => s.trim());

      const formData = new FormData();
      formData.append('titel', titel.trim());
      formData.append('zutaten', JSON.stringify(zutatenPayload));
      formData.append('schritte', JSON.stringify(schrittePayload));
      formData.append('tags', JSON.stringify(selectedTags));
      formData.append('kalorien', String(kalorien || ''));
      formData.append('portionen', String(portionen || ''));
      formData.append('kapitel', grund ? kapitel : '');

      if (bildDatei) {
        formData.append('bild', bildDatei);
      } else if (bildEntfernt) {
        formData.append('bild', '');
      }

      let id: string;

      if (mode === 'create') {
        formData.append('quell_typ', vorlage?.quell_typ ?? 'manual');
        if (vorlage?.quell_url) formData.append('quell_url', vorlage.quell_url);
        if (vorlage?.sprache_quelle) formData.append('sprache_quelle', vorlage.sprache_quelle);
        const rec = await pb.collection('recipes').create(formData);
        id = rec.id;
      } else {
        if (!recipe) throw new Error('Kein Rezept zum Bearbeiten.');
        formData.append('quell_typ', recipe.quell_typ);
        const rec = await pb.collection('recipes').update(recipe.id, formData, mitStand(stand));
        id = rec.id;
      }

      window.location.href = `/rezept/${id}`;
    } catch (e) {
      if (ueberholt(e)) {
        dazwischen = await letzteFassung(recipe!.id).then((f) => (f && werWar(f)) || 'Jemand', () => 'Jemand');
        status = 'idle';
        return;
      }
      status = 'fehler';
      const doppelt = !!(e as { response?: { data?: { quell_url?: unknown } } }).response?.data?.quell_url;
      fehlermeldung = doppelt ? 'Ein Rezept von dieser Seite ist schon im Buch oder im Papierkorb.' : 'Das Rezept ist noch nicht gespeichert. Bitte noch einmal versuchen.';
    }
  }
</script>

{#if rechercheOffen}<Recherche gericht={titelTeile(titel.trim())[0]} zutaten={zutatenZeilen.map((z) => z.zutat.trim()).filter(Boolean)} {bilder} on:zu={() => (rechercheOffen = false)} />{/if}
{#if !eingeloggt}
  <div class="leer"><p>Melde dich an, um Rezepte {mode === 'create' ? 'einzutragen' : 'zu ändern'}.</p><LoginButton /></div>
{:else}
  <form class="f" on:submit|preventDefault={absenden}>
    <label class="f-titel"><span class="nurvor">Titel</span><input type="text" bind:value={titel} placeholder="Wie heißt das Gericht?" required /></label>
    {#if titel.trim().length > 2}<button type="button" class="text-kn f-nach" aria-haspopup="dialog" on:click={() => (rechercheOffen = true)}><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.birne} /></svg>Raffinessen nachschlagen</button>{/if}

    <div class="f-kopf">
      <label class="f-zahl"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.leute} /></svg><input type="number" inputmode="numeric" bind:value={portionen} min="1" aria-label="Portionen" placeholder="4" />Portionen</label>
      <label class="f-zahl"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.flamme} /></svg><input type="number" inputmode="numeric" bind:value={kalorien} min="0" aria-label="Kalorien je Portion" placeholder={geschaetzt ? `≈ ${geschaetzt}` : 'von selbst'} title="Leer lassen: Die Kalorien werden aus den Zutaten geschätzt" />kcal</label>
    </div>

    <h2>Zutaten</h2>
    <ul class="f-zutaten">
      {#each zutatenZeilen as zeile, i (i)}
        {@const text = norm(zeile.zutat)}
        {@const bild = text ? bildVon(zeile.zutat, bilder) : ''}
        <li class="zutaten-zeile">
          <span class="zutat-bild" class:sucht={sucht[text]} class:leer-bild={!bild || bild === OHNE_BILD} aria-hidden="true">{#if bild && bild !== OHNE_BILD}{@html svg(bild)}{/if}</span>
          <input type="text" bind:value={zeile.menge} on:change={() => (zeile.rohtext = '')} placeholder="Menge" aria-label="Menge" class="f-menge" />
          <input type="text" bind:value={zeile.einheit} on:change={() => (zeile.rohtext = '')} placeholder="Einheit" aria-label="Einheit" class="f-einheit" />
          <input type="text" bind:value={zeile.zutat} on:change={() => { zeile.rohtext = ''; void bilderSuchen(); }} placeholder="Zutat" aria-label="Zutat" class="f-zutat" />
          <span class="f-kn">
            <Knopf icon="hoch" name="Nach oben" class="klein" disabled={i === 0} on:click={() => zutatHoch(i)} />
            <Knopf icon="runter" name="Nach unten" class="klein" disabled={i === zutatenZeilen.length - 1} on:click={() => zutatRunter(i)} />
            <Knopf icon="zu" name="Zutat entfernen" class="klein" on:click={() => zutatEntfernen(i)} />
          </span>
          {#if bild === OHNE_BILD && !sucht[text]}
            <p class="ohne-bild">
              {#if gewuenscht[text]}Symbol angefordert. Es erscheint hier, sobald es gezeichnet ist.
              {:else}Dafür gibt es noch kein Bild. <button type="button" on:click={() => symbolAnfordern(zeile.zutat)}>Symbol anfordern</button>{/if}
            </p>
          {/if}
        </li>
      {/each}
    </ul>
    <button type="button" class="text-kn" on:click={zutatHinzufuegen}>Weitere Zutat</button>
    {#if bildFehler}<p class="n-fehler" role="alert">{bildFehler}</p>{/if}

    <h2>Zubereitung</h2>
    <ol class="f-schritte">
      {#each schritte as _, i (i)}
        <li>
          <span>{i + 1}</span>
          <textarea bind:value={schritte[i]} rows={Math.min(8, Math.max(2, Math.ceil(schritte[i].length / 62)))} placeholder="Was ist zu tun?" aria-label="Schritt {i + 1}"></textarea>
          <span class="f-sprich"><Diktat art="schritt" klein name={schritte[i].trim() ? `Schritt ${i + 1} neu einsprechen` : `Schritt ${i + 1} einsprechen`} begriffe={zutatenZeilen.map((z) => z.zutat).filter(Boolean)} on:text={(e) => neuGesprochen(i, e.detail)} />{#if vorher[i]}<button type="button" class="text-kn" on:click={() => holeZurueck(i)}>Alten Text zurückholen</button>{/if}</span>
          <span class="f-kn">
            <Knopf icon="hoch" name="Nach oben" class="klein" disabled={i === 0} on:click={() => schrittHoch(i)} />
            <Knopf icon="runter" name="Nach unten" class="klein" disabled={i === schritte.length - 1} on:click={() => schrittRunter(i)} />
            <Knopf icon="zu" name="Schritt entfernen" class="klein" on:click={() => schrittEntfernen(i)} />
          </span>
        </li>
      {/each}
    </ol>
    <button type="button" class="text-kn" on:click={schrittHinzufuegen}>Weiterer Schritt</button>

    <h2>Tags</h2>
    <div class="fach-tags">
      {#each selectedTags as tag (tag)}<button type="button" class="tag an" aria-label="{tagName(tag)} entfernen" on:click={() => tagEntfernen(tag)}>{tagName(tag)}<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.zu} /></svg></button>{/each}
    </div>
    <input type="text" class="f-tag" bind:value={tagInput} on:input={tagInputChanged} on:keydown={tagKeydown} placeholder="Tag suchen, etwa koreanisch" aria-label="Tag suchen" autocomplete="off" />
    {#if tagVorschlaege.length}<div class="fach-tags">{#each tagVorschlaege as v (v)}<button type="button" class="tag" on:click={() => tagWaehlen(v)}>{tagName(v)}</button>{/each}</div>
    {:else if tagInput.trim()}<p class="ohne-bild">Diesen Tag gibt es im Katalog nicht.</p>{/if}

    <h2>Wohin damit?</h2>
    <div class="wahl f-wohin" role="radiogroup" aria-label="Wohin damit?">
      <label class:an={!grund}><input type="radio" bind:group={grund} value={false} /><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.buch} /></svg>Sammlung</label>
      <label class:an={grund}><input type="radio" bind:group={grund} value={true} /><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.birne} /></svg>Grundrezept</label>
    </div>
    {#if grund}
      <p class="ohne-bild">Steht in der Kochschule statt zwischen den Gerichten. Die Suche findet es weiterhin.</p>
      <div class="wahl f-kapitel" role="radiogroup" aria-label="Kapitel der Kochschule">
        {#each KAPITEL as [k, name, bild] (k)}<label class:an={kapitel === k}><input type="radio" bind:group={kapitel} value={k} on:change={() => { if (status === 'fehler') status = 'idle'; }} /><span class="tag-bild" aria-hidden="true">{@html svg(bild)}</span>{name}</label>{/each}
      </div>
    {/if}

    <h2>Foto</h2>
    <!-- svelte-ignore a11y-no-noninteractive-element-interactions -->
    <label class="f-foto" class:zieht={dragOver} on:paste={handlePaste} on:dragover={handleDragOver} on:dragleave={handleDragLeave} on:drop={handleDrop}>
      <input type="file" accept="image/*" on:change={handleBild} />
      {#if bildVorschau}<img src={bildVorschau} alt="Foto des Gerichts, zum Ändern antippen" />
      {:else}<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.foto} /></svg>Foto wählen oder hierher ziehen{/if}
    </label>
    {#if bildVorschau}<button type="button" class="text-kn" on:click={bildEntfernen}>Foto entfernen</button>{/if}

    {#if dazwischen}<div class="e-hinweis f-dazwischen" role="alert" use:insBild><p><b>{dazwischen} hat dieses Rezept inzwischen geändert.</b> Speicherst du deine Fassung, bleibt die andere unter „Fassungen“ erhalten.</p><button type="button" class="text-kn haupt" on:click={trotzdem}>Meine Fassung speichern</button><a class="text-kn" href="/rezept/{recipe?.id}" target="_blank">Andere Fassung ansehen</a></div>{/if}
    {#if status === 'fehler'}<p class="n-fehler" role="alert" use:insBild>{fehlermeldung}</p>{/if}
    <div class="n-los e-unten"><button type="submit" class="text-kn haupt" disabled={status === 'speichern'}>{status === 'speichern' ? 'Wird gespeichert …' : mode === 'create' ? 'Ins Buch' : 'Speichern'}</button><a class="text-kn" href={recipe ? `/rezept/${recipe.id}` : '/'}>Abbrechen</a></div>
  </form>
{/if}
