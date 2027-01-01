import type { Element } from 'domhandler';
import { describe, expect, it } from 'vitest';

import { type CheerioAPI, load } from '../index.js';

describe('.replaceWith() with multiple targets', () => {
  const html = '<p></p><p></p><u><i></i></u>';

  it.each<[string, (doc: CheerioAPI) => Element[]]>([
    ['several targets', (doc) => doc('p').get()],
    ['a target given twice', (doc) => [...doc('p'), doc('p')[0]]],
    // The content is also a target here.
    [
      'targets without a parent',
      (doc) => [...doc('p'), ...doc('u').remove()] as Element[],
    ],
  ])(
    '(elem) : should copy the content for %s, but move it to the last',
    (_, getTargets) => {
      const doc = load(`<p></p>${html}`, null, false);
      const content = doc('u');

      doc(getTargets(doc)).replaceWith(content);

      expect(doc.html()).toBe('<u><i></i></u>'.repeat(3));
      expect(doc('u').last()[0]).toBe(content[0]);
    },
  );

  it.each([
    {
      name: 'a node and its descendant',
      content: (doc: CheerioAPI) => doc('u, i'),
      expected: '<u></u><i></i><u></u><i></i>',
    },
    {
      name: 'a node given twice',
      content: (doc: CheerioAPI) => [doc('i')[0], doc('i')[0]],
      expected: '<i></i><i></i><u></u>',
    },
  ])(
    '(elems) : should give each target $name once',
    ({ content, expected }) => {
      const doc = load(html, null, false);

      doc('p').replaceWith(content(doc));

      expect(doc.html()).toBe(expected);
    },
  );

  it('(elems) : should remove a target after a live array was emptied', () => {
    const doc = load('<section><p><i></i></p></section>', null, false);

    doc('section, i').replaceWith(doc('p')[0].children);

    expect(doc.html()).toBe('');
  });
});
