/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly PUBLIC_POCKETBASE_URL?: string;
  readonly PUBLIC_EXT_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
