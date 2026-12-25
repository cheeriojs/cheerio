// oxlint-disable-next-line typescript/triple-slash-reference -- Oxlint needs the generated Astro content types referenced from this ambient declaration file.
/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />

// A CSS-only package, so it ships no type declarations of its own.
declare module '@docsearch/css';

/** Cheerio's version, injected by Vite from the root `package.json`. */
declare const __CHEERIO_VERSION__: string;

/** Set by component scripts so each adds its `astro:after-swap` listener once. */
interface Window {
  __cheerio_copy_install_swap?: boolean;
  __cheerio_docsearch_swap?: boolean;
  __cheerio_mobile_menu_swap?: boolean;
  __cheerio_sidebar_swap?: boolean;
}
