import type { SandpackThemeProp } from '@codesandbox/sandpack-react';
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
        // `${name}` in a template string isn't part of the string's text.
        scope: 'meta.template.expression',
        settings: { foreground: 'var(--color-slate-300)' },
      },
      {
        scope: ['entity.name.function', 'entity.name.tag'],
        settings: { foreground: 'var(--color-blue-400)' },
      },
      {
        // Types, and names where they are declared or imported.
        scope: [
          'variable.other.constant',
          'variable.other.readwrite.alias',
          'entity.name.type',
          'support.type',
        ],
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

/** The same colours for the live editor, which takes the rest from its dark theme. */
export const editorTheme: SandpackThemeProp = {
  colors: {
    surface1: 'var(--color-slate-800)',
    surface2: 'var(--color-slate-700)',
    surface3: 'var(--color-slate-900)',
    base: 'var(--color-slate-400)',
    clickable: 'var(--color-slate-300)',
    disabled: 'var(--color-slate-400)',
  },
  syntax: {
    plain: 'var(--color-slate-300)',
    comment: 'var(--color-slate-400)',
    punctuation: 'var(--color-slate-400)',
    keyword: 'var(--color-purple-400)',
    string: 'var(--color-green-400)',
    static: 'var(--color-slate-300)',
    property: 'var(--color-blue-400)',
    tag: 'var(--color-blue-400)',
    // Function calls, `$()` above all.
    definition: AMBER,
  },
};
