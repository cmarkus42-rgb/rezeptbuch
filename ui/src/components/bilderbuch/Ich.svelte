<script lang="ts">
  import { onMount } from 'svelte';
  import { abgelehnt, alsBenutzername, einladungen, ladeAus, ladeEin, linkZu, melde, NAME_HINWEIS, NAME_REGEL, type Einladung } from '../../lib/bilderbuch/konto';
  import { pb } from '../../lib/pocketbase';
  import { namenZeigen } from '../../lib/bilderbuch/zustand';
  import LoginButton from '../LoginButton.svelte';
  import EigeneKi from './EigeneKi.svelte';
  import Kopf from './Kopf.svelte';

  /** Rezepte sieht man auch ohne Konto. */
  export let offen = true;

  let bereit = false, angemeldet = false, darfEinladen = false, name = '', benutzername = '', wer = '', links: Einladung[] = [], alt = '', neu = '', dunkel = false;
  let meldung = '', fehler = '';

  const zeige = () => { angemeldet = pb.authStore.isValid; name = pb.authStore.model?.name ?? ''; wer = pb.authStore.model?.benutzername || pb.authStore.model?.email || ''; benutzername = pb.authStore.model?.benutzername ?? ''; darfEinladen = angemeldet && !!pb.authStore.model?.darf_einladen; if (darfEinladen) void ladeLinks(); };
  const ladeLinks = async () => { try { links = await einladungen(); } catch { links = []; } };
  onMount(() => { zeige(); namenZeigen.lade(); dunkel = document.documentElement.classList.contains('dark'); bereit = true; const ab = pb.authStore.onChange(zeige); if (angemeldet) pb.collection('users').authRefresh().catch(() => {}); return ab; });

  async function versuche(tun: () => Promise<unknown>, gut: string, schlecht: string) {
    meldung = fehler = '';
    try { await tun(); meldung = gut; } catch { fehler = schlecht; }
  }
  const nameSichern = () => versuche(async () => { const n = name.trim(); await pb.collection('users').update(pb.authStore.model!.id, { name: n }); await pb.collection('users').authRefresh(); }, 'Name gespeichert.', 'Der Name ist noch nicht gespeichert. Bitte noch einmal versuchen.');
  const passwortSichern = () => versuche(async () => {
    const ich = wer;
    await pb.collection('users').update(pb.authStore.model!.id, { oldPassword: alt, password: neu, passwordConfirm: neu });
    await melde(ich, neu); // die alte Anmeldung gilt danach nicht mehr
    alt = neu = '';
  }, 'Passwort geändert. Andere Geräte müssen sich neu anmelden.', 'Das Passwort ist nicht geändert. Stimmt das bisherige?');
  async function benutzernameSichern() {
    meldung = fehler = '';
    const b = alsBenutzername(benutzername);
    if (!NAME_REGEL.test(b)) { fehler = `Der Benutzername braucht ${NAME_HINWEIS}`; return; }
    try { await pb.collection('users').update(pb.authStore.model!.id, { benutzername: b }); await pb.collection('users').authRefresh(); meldung = `Du meldest dich jetzt mit „${b}“ an.`; }
    catch (e) { fehler = abgelehnt(e).benutzername ? 'Diesen Benutzernamen gibt es schon. Nimm einen anderen.' : 'Der Benutzername ist noch nicht gespeichert. Bitte noch einmal versuchen.'; }
  }
  async function gibWeiter(id: string) {
    meldung = fehler = '';
    const url = linkZu(id);
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'Einladung ins Rezeptbuch', url });
      else { await navigator.clipboard.writeText(url); meldung = 'Link kopiert. Er gilt für ein Konto und sieben Tage.'; }
    } catch (e) { if ((e as Error).name !== 'AbortError') meldung = `Kopiere diesen Link: ${url}`; }
  }
  async function einladen() {
    try { const e = await ladeEin(); await ladeLinks(); await gibWeiter(e.id); } catch { fehler = 'Der Link ließ sich nicht anlegen. Bitte noch einmal versuchen.'; }
  }
  const zurueckziehen = (id: string) => versuche(async () => { await ladeAus(id); await ladeLinks(); }, 'Der Link gilt nicht mehr.', 'Der Link ließ sich nicht zurückziehen. Bitte noch einmal versuchen.');
  const offenBis = (e: Einladung) => { const d = new Date(e.ablauf.replace(' ', 'T')); return d > new Date() ? `Offen bis ${d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}` : 'Abgelaufen'; };
  function hell() { dunkel = document.documentElement.classList.toggle('dark'); localStorage.setItem('theme', dunkel ? 'dark' : 'light'); }
</script>

<div class="e-seite i-seite">
  <Kopf titel={angemeldet && name ? name : 'Ich'} />
  {#if !bereit}<p class="leer">Einen Moment …</p>
  {:else}
    {#if !angemeldet}<div class="leer"><p>{offen ? 'Melde dich an, um Rezepte zu ändern, Notizen zu schreiben, einzukaufen und zu planen.' : 'Dieses Rezeptbuch gehört einem Freundeskreis. Melde dich an, um es aufzuschlagen.'}</p><LoginButton /></div>
    {:else}
      {#if meldung}<p class="e-hinweis" role="status">{meldung}</p>{/if}
      {#if fehler}<p class="n-fehler" role="alert">{fehler}</p>{/if}
      <form on:submit|preventDefault={nameSichern}><h2>Name</h2><p>Steht an deinen geteilten Notizen.</p><div><input type="text" bind:value={name} maxlength="60" aria-label="Name" autocomplete="given-name" /><button type="submit" class="text-kn" disabled={!name.trim()}>Name speichern</button></div></form>
      <form on:submit|preventDefault={benutzernameSichern}><h2>Benutzername</h2><p>Damit meldest du dich an.</p><div><input type="text" bind:value={benutzername} maxlength="30" aria-label="Benutzername" autocomplete="off" autocapitalize="none" spellcheck="false" /><button type="submit" class="text-kn" disabled={!benutzername.trim()}>Benutzername speichern</button></div></form>
      <form on:submit|preventDefault={passwortSichern}><h2>Passwort</h2><input type="text" class="nurvor" value={wer} autocomplete="username" readonly tabindex="-1" aria-hidden="true" /><div><input type="password" bind:value={alt} placeholder="Bisheriges Passwort" aria-label="Bisheriges Passwort" autocomplete="current-password" /><input type="password" bind:value={neu} minlength="8" placeholder="Neues, mindestens 8 Zeichen" aria-label="Neues Passwort" autocomplete="new-password" /><button type="submit" class="text-kn" disabled={!alt || neu.length < 8}>Passwort ändern</button></div></form>
    {/if}
    {#if darfEinladen}
      <section id="einladen"><h2>Freunde einladen</h2><p class="an-klein">Ein Konto gibt es nur mit einem Link von dir. Wer eins hat, darf alle Rezepte ändern.</p>
        <div><button type="button" class="text-kn haupt" on:click={einladen}>Einladungslink erstellen</button></div>
        <ul class="i-links">{#each links as l (l.id)}{@const da = l.expand?.users_via_einladung?.[0]}
          <li><span>{da ? `${da.name || da.benutzername} ist dabei` : offenBis(l)}</span>{#if !da}{#if offenBis(l) !== 'Abgelaufen'}<button type="button" class="text-kn" on:click={() => gibWeiter(l.id)}>Weitergeben</button>{/if}<button type="button" class="text-kn" on:click={() => zurueckziehen(l.id)}>Zurückziehen</button>{/if}</li>{/each}</ul>
      </section>
    {/if}
    <section id="rundgang"><h2>Rundgang</h2><p class="an-klein">Die Möhre führt dich einmal durchs Buch. Einzelne Seiten erklärt sie hinter dem Fragezeichen.</p><div><button type="button" class="text-kn rundgang-los">Rundgang starten</button></div></section>
    <section id="anzeige"><h2>Anzeige</h2><div><button type="button" class="text-kn" on:click={hell}>{dunkel ? 'Hell anzeigen' : 'Dunkel anzeigen'}</button><button type="button" class="text-kn" aria-pressed={$namenZeigen} on:click={() => namenZeigen.update((n) => !n)}>{$namenZeigen ? 'Symbole ohne Namen' : 'Symbole benennen'}</button></div></section>
    {#if angemeldet}<section id="wuensche"><h2>Wünsche und Fehler</h2><p class="an-klein">Dir fehlt etwas, oder etwas klemmt? Schreib oder sprich es auf.</p><div><a class="text-kn" href="/melden?seite=/ich">Wunsch oder Fehler melden</a></div></section>{/if}
    {#if angemeldet}<EigeneKi />{/if}
    {#if angemeldet}<section id="papierkorb"><h2>Papierkorb</h2><div><a class="text-kn" href="/papierkorb">Gelöschte Rezepte ansehen</a></div></section>{/if}
    <section id="wer"><h2>Wer sieht was?</h2><dl>
      {#if offen}<dt>Alle</dt><dd>Rezepte und Menüs. Ändern kann sie, wer angemeldet ist.</dd>{/if}
      <dt>Alle Angemeldeten</dt><dd>{offen ? '' : 'Rezepte und Menüs. '}Geteilte Notizen, frühere Fassungen und wer sie geschrieben hat, der Papierkorb.</dd>
      <dt>Nur du</dt><dd>Private Notizen, Einkaufszettel und Wochenplan.</dd>
      <dt>Du und wer das Rezeptbuch betreibt</dt><dd>Deine Wünsche und Fehlermeldungen.</dd>
      <dt>Deine KI und ihr Anbieter</dt><dd>Nur wenn du sie verbindest: was sie an Rezepten, Menüs, Einkaufszettel und Wochenplan abruft. Deine Notizen nie.</dd>
      <dt>Nur dieses Gerät</dt><dd>Portionen, abgehakte Zutaten, laufende Uhren.</dd>
    </dl></section>
    {#if angemeldet}<LoginButton />{/if}
  {/if}
</div>
