import { defineConfig } from 'astro/config';
import svelte from '@astrojs/svelte';
import node from '@astrojs/node';

export default defineConfig({
  output: 'server',
  // Es gibt keine Cookies, also nichts, was fremde Formulare ausnutzen könnten. Die Prüfung würde /oauth/token sperren, das KI-Dienste ohne Origin aufrufen.
  security: { checkOrigin: false },
  adapter: node({ mode: 'standalone' }),
  // Alles in dist/: Der Server läuft ohne node_modules
  vite: { ssr: { noExternal: true } },
  integrations: [svelte()],
});
