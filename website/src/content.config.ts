import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { defineCollection } from 'astro:content';
import { typerefLoader } from 'typeref/astro';

const docs = defineCollection({
  loader: glob({ pattern: '**/[^_]*.{md,mdx}', base: './src/content/docs' }),
  schema: z.object({
    title: z.string().optional(),
    description: z.string().optional(),
    sidebar_position: z.number().optional(),
    sidebar_label: z.string().optional(),
  }),
});

const string = z.string();
const stringOrStrings = z.union([string, z.array(string)]);

const blog = defineCollection({
  loader: glob({ pattern: '**/[^_]*.{md,mdx}', base: './src/content/blog' }),
  schema: z.object({
    title: string,
    slug: string.optional(),
    authors: stringOrStrings.optional(),
    tags: z.array(string).optional(),
    date: z.date().optional(),
  }),
});

// The API reference, documented from the package's declaration files.
const api = defineCollection({
  loader: typerefLoader({
    root: '..',
    basePath: '/docs/api/',
    entryPoints: ['.'],
    readme: false,
    // `Cheerio` has a page per category of its methods.
    categoryPages: 30,
    links: {
      domhandler: 'https://domhandler.js.org/',
      parse5: 'https://parse5.js.org/{kind}/parse5.{name}.html',
    },
  }),
});

export const collections = { docs, blog, api };
