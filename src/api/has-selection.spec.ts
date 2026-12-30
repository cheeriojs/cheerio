import type { Element } from 'domhandler';
import { describe, expect, it } from 'vitest';

import { food } from '../__fixtures__/fixtures.js';
import { load } from '../index.js';

describe('.has', () => {
  it('(selection) : should read the ancestors of each element once', () => {
    const n = 1000;
    // Two spans share each `p`, so the second walk stops at it.
    const $doc = load('<div><p><span></span><span></span></p></div>'.repeat(n));
    const $divs = $doc('div');
    const $spans = $doc('span');
    const counts = { reads: 0, sharedReads: 0 };
    for (const node of $doc('div, p, span')) {
      const { parent, name } = node;
      Object.defineProperty(node, 'parent', {
        get() {
          counts.reads++;
          if (name === 'p') counts.sharedReads++;
          return parent;
        },
      });
    }
    expect($divs.has($spans)).toHaveLength(n);
    expect(counts.reads).toBeLessThan(n * 5);
    expect(counts.sharedReads).toBe(n);
    counts.reads = 0;
    expect($doc('nothing').has($spans)).toHaveLength(0);
    expect(counts.reads).toBe(0);
  });

  it('(selection) : should not read above an element once it matches', () => {
    const $doc = load('<article><section><p></p><p></p></section></article>');
    const [article] = $doc('article').toArray();
    let reads = 0;
    const { parent } = article;
    Object.defineProperty(article, 'parent', {
      get() {
        reads++;
        return parent;
      },
    });
    const $p = $doc('p');
    const second = $p[1];
    // Once every selected element matches, the rest of the selection is not read.
    Object.defineProperty($p, 1, {
      get() {
        reads++;
        return second;
      },
    });
    expect($doc('section').has($p)).toHaveLength(1);
    expect(reads).toBe(0);
  });

  it('(selection) : should not read above the last unmatched element when testing it', () => {
    const $doc = load('<article><section><p></p></section></article>');
    const [body] = $doc('body').toArray();
    const [article] = $doc('article').toArray();
    let reads = 0;
    const { parent } = body;
    Object.defineProperty(body, 'parent', {
      get() {
        reads++;
        return parent;
      },
    });
    const $section = $doc('section');
    expect($section.has($doc('section, p'))).toHaveLength(1);
    const $outer = $doc([article, $section[0], article]);
    expect($outer.has($section).toArray()).toStrictEqual([article, article]);
    expect(reads).toBe(0);
  });

  it('(selection) : should skip vacant entries', () => {
    const $ = load(food);
    const entries: Element[] = [];
    entries[1] = $('.pear')[0];
    expect($('#fruits, #vegetables').has($(entries)).toArray()).toStrictEqual(
      $('#fruits').toArray(),
    );
  });
});
