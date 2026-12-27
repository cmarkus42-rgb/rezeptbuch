<script lang="ts">
  import { onMount } from 'svelte';
  import { vergissPrivates } from '../lib/bilderbuch/mein';
  import { melde } from '../lib/bilderbuch/konto';
  import { pb } from '../lib/pocketbase';
  import { eigenerPfad } from '../lib/bilderbuch/pfad';
  import Knopf from './bilderbuch/Knopf.svelte';

  let eingeloggt = false;
  let zeigeModal = false;
  let wer = '';
  let passwort = '';
  let fehler = '';
  let laden = false;

  onMount(() => {
    eingeloggt = pb.authStore.isValid;
    zeigeModal = !eingeloggt && new URLSearchParams(location.search).has('weiter'); // kommt von der Tür (lib/tuer.ts)
    pb.authStore.onChange(() => {
      eingeloggt = pb.authStore.isValid;
    });
  });

  async function anmelden() {
    if (!wer.trim() || !passwort) return;
    laden = true;
    fehler = '';
    try {
      await melde(wer, passwort);
      zeigeModal = false;
      wer = '';
      passwort = '';
      const weiter = eigenerPfad(new URLSearchParams(location.search).get('weiter'));
      if (weiter) window.location.replace(weiter); else window.location.reload();
    } catch (e) {
      fehler = (e as { status?: number }).status === 429 ? 'Zu viele Versuche. Warte eine Minute und probier es noch einmal.' : 'Anmeldung fehlgeschlagen. Stimmen Benutzername und Passwort?';
    } finally {
      laden = false;
    }
  }

  function abmelden() {
    vergissPrivates();
    pb.authStore.clear();
    window.location.reload();
  }

  function schliessenBeiEsc(e: KeyboardEvent) {
    if (e.key === 'Escape') zeigeModal = false;
  }
</script>

<svelte:window on:keydown={schliessenBeiEsc} />

{#if eingeloggt}
  <button type="button" class="text-kn" on:click={abmelden}>Abmelden</button>
{:else}
  <button type="button" class="text-kn haupt" on:click={() => (zeigeModal = true)}>Anmelden</button>
{/if}

{#if zeigeModal}
  <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
  <div class="schleier" on:click|self={() => (zeigeModal = false)}>
    <div class="fenster" role="dialog" aria-modal="true" aria-label="Anmelden">
      <Knopf icon="zu" name="Schließen" class="schliess klein" on:click={() => (zeigeModal = false)} />
      <h2>Anmelden</h2>
      <form class="an-form" on:submit|preventDefault={anmelden}>
        <label>Benutzername<input type="text" bind:value={wer} disabled={laden} autocomplete="username" autocapitalize="none" spellcheck="false" required /></label>
        <label>Passwort<input type="password" bind:value={passwort} disabled={laden} autocomplete="current-password" required /></label>
        {#if fehler}<p class="n-fehler" role="alert">{fehler}</p>{/if}
        <button type="submit" class="text-kn haupt" disabled={laden || !wer.trim() || !passwort}>{laden ? 'Einen Moment …' : 'Anmelden'}</button>
        <p class="an-klein">Noch kein Konto? Lass dir von jemandem mit Konto einen Einladungslink schicken.</p>
      </form>
    </div>
  </div>
{/if}
