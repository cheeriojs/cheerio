import type { ShikiConfig } from 'astro';

const AMBER = 'var(--color-amber-300)';

/** Syntax highlighting in the site's own palette, for dark backgrounds. */
export const codeHighlighting = {
  theme: {
    name: 'cheerio',
    type: 'dark',
    colors: {
      'editor.background': 'var(--color-slate-800)',
      'editor.foreground': 'var(--color-slate-300)',
    },
    settings: [
      {
        scope: ['comment', 'punctuation', 'meta.brace', 'keyword.operator'],
        settings: { foreground: 'var(--color-slate-400)' },
      },
      {
        scope: ['keyword', 'storage'],
        settings: { foreground: 'var(--color-purple-400)' },
      },
      {
        scope: ['string', 'punctuation.definition.string'],
        settings: { foreground: 'var(--color-green-400)' },
      },
      {
        scope: 'entity.name.function',
        settings: { foreground: 'var(--color-blue-400)' },
      },
      {
        // Names where they are declared or imported.
        scope: ['variable.other.constant', 'variable.other.readwrite.alias'],
        settings: { foreground: AMBER },
      },
    ],
  },
  transformers: [
    {
      // In `$('h2')`, the grammar can't tell `$` from any other function.
      tokens(lines) {
        for (const token of lines.flat()) {
          if (token.content.trim() === '$') token.color = AMBER;
        }
      },
    },
  ],
} satisfies Partial<ShikiConfig>;
