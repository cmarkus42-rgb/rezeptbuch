<script lang="ts">
  import { onMount } from 'svelte';
  import { ICON } from '../../lib/bilderbuch/symbole.js';
  import { pb } from '../../lib/pocketbase';
  import Diktat from './Diktat.svelte';
  import Knopf from './Knopf.svelte';

  export let rezeptId: string;
  export let begriffe: string[] = [];

  interface Notiz { id: string; autor: string; text: string; geteilt: boolean; created: string; expand?: { autor?: { name: string } } }
  const notizen = pb.collection('notizen'), entwurf = `rezeptbuch-notiz-${rezeptId}`;

  let angemeldet = false, ich = '', name = '', brauchtName = false;
  let liste: Notiz[] = [], text = '', geteilt = false, offen: string | null = null; // offen: Kennung der bearbeiteten Notiz, '' für eine neue
  let speichert = false, fehler = '', loeschen: string | null = null;

  async function lade() {
    try {
      liste = await notizen.getFullList<Notiz>({ filter: pb.filter('rezept = {:rezeptId}', { rezeptId }), sort: '-created', expand: 'autor', requestKey: null });
    } catch {
      fehler = 'Die Notizen lassen sich gerade nicht laden.';
    }
  }
  function anmeldung() {
    angemeldet = pb.authStore.isValid;
    ich = pb.authStore.model?.id ?? '';
    brauchtName = angemeldet && !pb.authStore.model?.name;
  }
  onMount(() => {
    anmeldung();
    if (!angemeldet) return;
    void lade();
    try { const alt = localStorage.getItem(entwurf); if (alt) { text = alt; offen = ''; } } catch { /* kein Speicher */ }
  });
  // Ein angefangener Text übersteht den Seitenwechsel
  $: if (offen === '') { try { if (text) localStorage.setItem(entwurf, text); else localStorage.removeItem(entwurf); } catch { /* kein Speicher */ } }

  const neu = () => { offen = ''; text = ''; geteilt = false; fehler = ''; };
  const bearbeite = (n: Notiz) => { offen = n.id; text = n.text; geteilt = n.geteilt; fehler = ''; };
  const zu = () => { try { localStorage.removeItem(entwurf); } catch { /* kein Speicher */ } offen = null; text = ''; };

  async function speichere() {
    if (!text.trim() || speichert) return;
    speichert = true; fehler = '';
    try {
      if (geteilt && brauchtName && name.trim()) { await pb.collection('users').update(ich, { name: name.trim() }); await pb.collection('users').authRefresh(); brauchtName = false; }
      if (offen) await notizen.update(offen, { text: text.trim(), geteilt }); else await notizen.create({ rezept: rezeptId, autor: ich, text: text.trim(), geteilt });
      zu();
      await lade();
    } catch {
      fehler = 'Die Notiz ist noch nicht gespeichert. Bitte noch einmal versuchen.';
    } finally {
      speichert = false;
    }
  }
  async function entferne(id: string) {
    try { await notizen.delete(id); loeschen = null; await lade(); } catch { fehler = 'Die Notiz ließ sich nicht löschen.'; }
  }
  const tag = (d: string) => new Date(d.replace(' ', 'T')).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
</script>

{#if angemeldet}
  <section class="notizen" aria-label="Notizen">
    <div class="n-kopf"><h2>Notizen</h2>{#if offen === null}<Knopf icon="plus" name="Notiz schreiben" on:click={neu} />{/if}</div>

    {#if offen !== null}
      <form on:submit|preventDefault={speichere}>
        <textarea bind:value={text} rows="3" maxlength="5000" placeholder="Was ist dir aufgefallen?" aria-label="Notiz"></textarea>
        <Diktat {begriffe} on:text={(e) => (text = text.trim() ? `${text.trim()} ${e.detail}` : e.detail)} />
        <div class="wahl" role="radiogroup" aria-label="Wer sieht die Notiz?">
          <label class:an={!geteilt}><input type="radio" bind:group={geteilt} value={false} /><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.schloss} /></svg>Nur ich</label>
          <label class:an={geteilt}><input type="radio" bind:group={geteilt} value={true} /><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.leute} /></svg>Alle</label>
        </div>
        {#if geteilt && brauchtName}<label class="n-name">Dein Name an geteilten Notizen <input type="text" bind:value={name} maxlength="60" autocomplete="given-name" /></label>{/if}
        <div class="n-los"><button type="submit" class="text-kn haupt" disabled={!text.trim() || speichert}>Speichern</button><button type="button" class="text-kn" on:click={zu}>Verwerfen</button></div>
      </form>
    {/if}
    {#if fehler}<p class="n-fehler" role="alert">{fehler}</p>{/if}

    <ul>
      {#each liste.filter((n) => n.id !== offen) as n (n.id)}
        <li>
          <svg class="ic" viewBox="0 0 24 24" role="img" aria-label={n.geteilt ? 'Für alle' : 'Nur für dich'}><path d={n.geteilt ? ICON.leute : ICON.schloss} /></svg>
          <div><p>{n.text}</p><small>{n.autor === ich ? 'Du' : n.expand?.autor?.name || 'Ohne Namen'}, {tag(n.created)}</small></div>
          {#if n.autor === ich}
            {#if loeschen === n.id}
              <span class="n-los"><button type="button" class="text-kn haupt" on:click={() => entferne(n.id)}>Löschen</button><button type="button" class="text-kn" on:click={() => (loeschen = null)}>Behalten</button></span>
            {:else}
              <span class="n-kn"><Knopf icon="stift" name="Notiz ändern" class="klein" on:click={() => bearbeite(n)} /><Knopf icon="muell" name="Notiz löschen" class="klein" on:click={() => (loeschen = n.id)} /></span>
            {/if}
          {/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}
