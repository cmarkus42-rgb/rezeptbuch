<script lang="ts">
  import Knopf from './Knopf.svelte';
  export let titel: string;
  export let zurueck = '/';
</script>

<header class="e-oben"><Knopf icon="zurueck" name="Zurück" href={zurueck} /><h1>{titel}</h1><span class="luft"></span><slot /><Knopf icon="frage" name="Erklärungen" class="hilfe-kn" /></header>
