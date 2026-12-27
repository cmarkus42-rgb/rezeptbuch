<script lang="ts">
  import { onMount } from 'svelte';
  import { melde } from '../../lib/bilderbuch/konto';
  import { vergissPrivates } from '../../lib/bilderbuch/mein';
  import { pb } from '../../lib/pocketbase';
  import Kopf from './Kopf.svelte';

  export let name = '';
  /** Dienst, an den der Zugang geht; leer: ein Programm auf diesem Gerät. */
  export let wohin = '';
  export let anfrage = '';
  export let nein = '';

  let bereit = false, angemeldet = false, wer = '', passwort = '', ich = '', fehler = '', arbeitet = false;
  const zeige = () => { angemeldet = pb.authStore.isValid; ich = pb.authStore.model?.name || pb.authStore.model?.benutzername || ''; };
  onMount(() => { zeige(); bereit = true; });

  async function verbinde() {
    arbeitet = true; fehler = '';
    try {
      if (!angemeldet) {
        try { await melde(wer, passwort); } catch { fehler = 'Anmeldung fehlgeschlagen. Stimmen Benutzername und Passwort?'; arbeitet = false; return; }
        passwort = ''; zeige();
      }
      const a = await fetch('/oauth/zusage', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: pb.authStore.token }, body: JSON.stringify({ anfrage }) });
      if (a.ok) { location.replace((await a.json()).weiter); return; }
      if (a.status === 401) { pb.authStore.clear(); zeige(); fehler = 'Deine Anmeldung ist abgelaufen. Melde dich noch einmal an.'; }
      else fehler = 'Das hat nicht geklappt. Bitte noch einmal versuchen.';
    } catch { fehler = 'Das hat nicht geklappt. Bitte noch einmal versuchen.'; }
    arbeitet = false;
  }
  const anderes = () => { vergissPrivates(); pb.authStore.clear(); zeige(); };
</script>

<div class="e-seite i-seite">
  <Kopf titel="KI verbinden" />
  {#if !anfrage}<p>Diese Verbindungsanfrage ist unvollständig oder kommt von einem Dienst, den das Rezeptbuch nicht kennt. Erlaubt sind Claude, ChatGPT, Gemini und Programme auf deinem eigenen Gerät. <a href="/ich#ki">So verbindest du deine KI</a></p>
  {:else if !bereit}<p class="leer">Einen Moment …</p>
  {:else}
    <p class="an-gruss"><b>{name}</b> möchte dein Rezeptbuch benutzen. {wohin ? `Der Zugang geht an ${wohin}.` : 'Der Zugang geht an ein Programm auf diesem Gerät.'}</p>
    <dl>
      <dt>Lesen</dt><dd>Rezepte, Menüs, Warenkunde, deinen Wochenplan und deine Einkaufsliste</dd>
      <dt>Schreiben</dt><dd>Rezepte und Menüs für alle anlegen, deine Einkaufsliste und deinen Wochenplan füllen</dd>
      <dt>Nicht</dt><dd>Etwas ändern oder löschen, deine Notizen lesen, dein Passwort sehen</dd>
    </dl>
    <p class="an-klein ki-hinweis">Was die KI hier liest, bekommt auch ihr Anbieter. Verbinde nur, was du selbst gerade eingerichtet hast. Trennen kannst du jederzeit unter „Ich“.</p>
    <form class="an-form" on:submit|preventDefault={verbinde}>
      {#if angemeldet}<p>Angemeldet als <b>{ich}</b>. <button type="button" class="ki-anders" on:click={anderes}>Anderes Konto</button></p>
      {:else}
        <label>Benutzername<input type="text" bind:value={wer} autocomplete="username" autocapitalize="none" spellcheck="false" required /></label>
        <label>Passwort<input type="password" bind:value={passwort} autocomplete="current-password" required /></label>
      {/if}
      {#if fehler}<p class="n-fehler" role="alert">{fehler}</p>{/if}
      <button type="submit" class="text-kn haupt" disabled={arbeitet || (!angemeldet && (!wer.trim() || !passwort))}>{arbeitet ? 'Einen Moment …' : angemeldet ? 'Verbinden' : 'Anmelden und verbinden'}</button>
      <a class="text-kn" href={nein}>Abbrechen</a>
    </form>
  {/if}
</div>
