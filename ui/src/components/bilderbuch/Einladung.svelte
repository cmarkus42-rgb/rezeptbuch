<script lang="ts">
  import { onMount } from 'svelte';
  import { abgelehnt, alsBenutzername, melde, NAME_HINWEIS, NAME_REGEL, type Einladung } from '../../lib/bilderbuch/konto';
  import { ICON } from '../../lib/bilderbuch/symbole.js';
  import { pb } from '../../lib/pocketbase';
  import Film from './Film.svelte';
  import Kopf from './Kopf.svelte';

  /** Rezepte sieht man auch ohne Konto. */
  export let offen = true;

  let stand: 'laedt' | 'gut' | 'ungueltig' | 'drin' = 'laedt', einladung: Einladung | null = null;
  let name = '', passwort = '', fehler = '', arbeitet = false, film = false;

  onMount(async () => {
    if (pb.authStore.isValid) { stand = 'drin'; return; }
    try {
      einladung = await pb.collection('einladungen').getOne<Einladung>(location.hash.slice(1), { requestKey: null });
      stand = new Date(einladung.ablauf.replace(' ', 'T')) > new Date() ? 'gut' : 'ungueltig';
      film = stand === 'gut';
    } catch { stand = 'ungueltig'; }
  });
  async function anlegen() {
    fehler = '';
    if (!NAME_REGEL.test(alsBenutzername(name))) { fehler = `Der Benutzername braucht ${NAME_HINWEIS}`; return; }
    arbeitet = true;
    try {
      await pb.collection('users').create({ benutzername: alsBenutzername(name), name: name.trim(), password: passwort, passwordConfirm: passwort, einladung: einladung!.id });
      await melde(name, passwort);
      location.replace('/');
    } catch (e) {
      const f = abgelehnt(e);
      fehler = f.benutzername ? 'Diesen Benutzernamen gibt es schon. Nimm einen anderen.' : f.einladung ? 'Mit diesem Link wurde schon ein Konto angelegt. Bitte um einen neuen.' : f.password ? 'Das Passwort braucht mindestens 8 Zeichen.' : 'Das hat nicht geklappt. Vielleicht ist der Link abgelaufen.';
    }
    arbeitet = false;
  }
</script>

<div class="e-seite i-seite">
  <Kopf titel="Willkommen" />
  {#if stand === 'laedt'}<p class="leer">Einen Moment …</p>
  {:else if stand === 'drin'}<p>Du bist schon angemeldet. <a href="/">Zu den Rezepten</a></p>
  {:else if stand === 'ungueltig'}<p>Dieser Einladungslink ist abgelaufen oder unvollständig. Bitte um einen neuen.{#if offen}{" "}Ansehen kannst du <a href="/">die Rezepte</a> auch ohne Konto.{/if}</p>
  {:else}
    <p class="an-gruss">{einladung?.name ? `${einladung.name} lädt dich ins gemeinsame Rezeptbuch ein.` : 'Du bist ins gemeinsame Rezeptbuch eingeladen.'} Mit einem Konto kannst du Rezepte eintragen, Notizen schreiben, einkaufen und planen.</p>
    <button type="button" class="text-kn an-film" on:click={() => (film = true)}><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.los} /></svg>Film ansehen, 28 Sekunden</button>
    <form class="an-form" on:submit|preventDefault={anlegen}>
      <label>Benutzername<input type="text" bind:value={name} autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="30" required /></label>
      <label>Passwort, mindestens 8 Zeichen<input type="password" bind:value={passwort} autocomplete="new-password" minlength="8" maxlength="70" required /></label>
      <p class="an-klein">Merk dir das Passwort gut oder lass es deinen Browser speichern. Eine Mailadresse fragen wir nicht, deshalb kann es dir niemand zuschicken.</p>
      {#if fehler}<p class="n-fehler" role="alert">{fehler}</p>{/if}
      <button type="submit" class="text-kn haupt" disabled={arbeitet || !name.trim() || passwort.length < 8}>{arbeitet ? 'Einen Moment …' : 'Konto anlegen'}</button>
    </form>
  {/if}
</div>

{#if film}<Film on:zu={() => (film = false)} />{/if}
