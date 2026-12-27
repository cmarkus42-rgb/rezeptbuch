<script lang="ts">
  import { onMount } from 'svelte';
  import { compressImage } from '../../lib/imageUtils';
  import { meine, sende, STAND, type MeldeArt, type Meldung } from '../../lib/bilderbuch/meldungen';
  import { eigenerPfad } from '../../lib/bilderbuch/pfad';
  import { pb } from '../../lib/pocketbase';
  import { ICON } from '../../lib/bilderbuch/symbole.js';
  import LoginButton from '../LoginButton.svelte';
  import Diktat from './Diktat.svelte';
  import Knopf from './Knopf.svelte';
  import Kopf from './Kopf.svelte';
  import Postfach from './Postfach.svelte';

  const HOECHSTENS = 3, ARTEN: [MeldeArt, string, keyof typeof ICON][] = [['wunsch', 'Wunsch', 'birne'], ['fehler', 'Fehler', 'achtung']];
  let bereit = false, angemeldet = false, art: MeldeArt = 'wunsch', text = '', seite = '', bilder: { datei: File; vorschau: string }[] = [];
  let arbeitet = false, fehler = '', danke = false, liste: Meldung[] = [], postfach = false;

  onMount(() => {
    const p = new URLSearchParams(location.search);
    seite = eigenerPfad(p.get('seite'));
    if (p.get('art') === 'fehler') art = 'fehler';
    angemeldet = pb.authStore.isValid; bereit = true;
    if (angemeldet) { void lade(); pb.collection('users').authRefresh({ requestKey: null }).then((a) => { postfach = !!a.record.postfach; }, () => {}); }
  });
  const lade = async () => { try { liste = await meine(); } catch { /* die Liste ist nur Zugabe */ } };

  async function nimm(e: Event) {
    const i = e.currentTarget as HTMLInputElement, neu = [...(i.files ?? [])].slice(0, HOECHSTENS - bilder.length);
    i.value = '';
    for (const d of neu) { const datei = await compressImage(d, { maxSize: 2000 }).catch(() => d); bilder = [...bilder, { datei, vorschau: URL.createObjectURL(datei) }]; }
  }
  function weg(n: number) { URL.revokeObjectURL(bilder[n].vorschau); bilder = bilder.filter((_, i) => i !== n); }
  async function los() {
    arbeitet = true; fehler = ''; danke = false;
    try {
      await sende(art, text, bilder.map((b) => b.datei), seite);
      bilder.forEach((b) => URL.revokeObjectURL(b.vorschau));
      text = ''; bilder = []; danke = true; void lade();
    } catch { fehler = 'Das ist nicht angekommen. Dein Text steht noch hier, bitte noch einmal senden.'; }
    arbeitet = false;
  }
</script>

<div class="e-seite i-seite">
  <Kopf titel="Wünsche und Fehler" zurueck={seite || '/'} />
  {#if !bereit}<p class="leer">Einen Moment …</p>
  {:else if !angemeldet}<div class="leer"><p>Melde dich an, um dir etwas zu wünschen oder einen Fehler zu melden.</p><LoginButton /></div>
  {:else}
    {#if postfach}<Postfach /><h2>Selbst etwas melden</h2>{/if}
    <form class="e-feld" on:submit|preventDefault={los}>
      <div class="wahl" role="radiogroup" aria-label="Was möchtest du loswerden?">
        {#each ARTEN as [a, name, icon]}<label class:an={art === a}><input type="radio" name="art" value={a} bind:group={art} /><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON[icon]} /></svg>{name}</label>{/each}
      </div>
      <textarea bind:value={text} rows="5" maxlength="4000" required aria-label={art === 'wunsch' ? 'Dein Wunsch' : 'Der Fehler'} placeholder={art === 'wunsch' ? 'Was fehlt dir, und wobei würde es helfen?' : 'Was hast du gemacht, und was ist stattdessen passiert?'} on:input={() => (danke = false)}></textarea>
      {#if bilder.length}<ul class="e-fotos">{#each bilder as b, i (b.vorschau)}<li><img src={b.vorschau} alt="Bild {i + 1}" /><Knopf icon="zu" name="Bild entfernen" class="klein e-weg" on:click={() => weg(i)} /></li>{/each}</ul>{/if}
      <div class="e-wege">
        <Diktat name="Diktieren" on:text={(e) => { text = text.trim() ? `${text.trim()} ${e.detail}` : e.detail; danke = false; }} />
        {#if bilder.length < HOECHSTENS}<label class="e-weg-kn"><input type="file" accept="image/jpeg,image/png,image/webp" multiple on:change={nimm} /><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.bilder} /></svg>Bild dazu</label>{/if}
      </div>
      <p class="e-hinweis">Mit dabei: dein Name{#if seite}, die Seite, von der du kommst{/if}{#if art === 'fehler'}, welchen Browser du benutzt{/if}. Lesen kann das nur, wer das Rezeptbuch betreibt.</p>
      {#if fehler}<p class="n-fehler" role="alert">{fehler}</p>{/if}
      {#if danke}<p role="status">Danke, ist angekommen. Hier unten siehst du, was daraus wird.</p>{/if}
      <div class="n-los"><button type="submit" class="text-kn haupt" disabled={arbeitet || !text.trim()}>{arbeitet ? 'Wird gesendet …' : 'Senden'}</button></div>
    </form>
    {#if liste.length}
      <section><h2>Deine Meldungen</h2>
        <ul class="m-liste">{#each liste as m (m.id)}
          <li><svg class="ic" viewBox="0 0 24 24" role="img" aria-label={m.art === 'wunsch' ? 'Wunsch' : 'Fehler'}><path d={m.art === 'wunsch' ? ICON.birne : ICON.achtung} /></svg>
            <div><p>{m.text}</p><small>{STAND[m.stand]}, gemeldet am {new Date(m.created.replace(' ', 'T')).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}</small>{#if m.antwort}<p class="m-antwort">{m.antwort}</p>{/if}</div></li>
        {/each}</ul>
      </section>
    {/if}
  {/if}
</div>
