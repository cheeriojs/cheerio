import { describe, expect, it } from 'vitest';

import { load } from '../index.js';

describe('.has with a selector', () => {
  it('should stop at the first match in a container', () => {
    const $ = load(`<ul>${'<li></li>'.repeat(100)}</ul>`);
    const reads: unknown[] = [];
    for (const el of $('li')) {
      const { parent } = el;
      Object.defineProperty(el, 'parent', {
        get() {
          reads.push(el);
          return parent;
        },
      });
    }

    expect($('ul').has('li')).toHaveLength(1);
    expect(reads).toHaveLength(0);
  });

  it('should test each sibling once for a leading sibling combinator', () => {
    let tested = 0;
    const $ = load('<div></div>'.repeat(100), {
      pseudos: { counted: () => ++tested < 0 },
    });

    expect($('div').has('~ :counted')).toHaveLength(0);
    expect(tested).toBeGreaterThanOrEqual(100);
    expect(tested).toBeLessThan(110);
  });

  it('should search only the selected elements for siblings, each once', () => {
    let tested = 0;
    const $ = load(`<div><div></div><b></b></div>${'<p></p>'.repeat(100)}`, {
      pseudos: { counted: () => ++tested > 0 },
    });

    const [outer, inner] = $('div');
    expect($([outer, outer, inner]).has('+ :counted').get()).toStrictEqual([
      outer,
      outer,
    ]);
    expect(tested).toBe(3);
  });

  it('should skip a hole in the selection', () => {
    const $ = load('<div></div><div><b></b><span></span></div>');
    const $all = $('div, b');
    const [, div] = $all;
    delete $all[0];

    expect($all.has('+ span').get()).toStrictEqual([div]);
  });

  it('should match siblings in detached trees and across documents', () => {
    const html = '<div class="a"><div></div><span></span></div>';
    const $ = load(html);
    const $detached = $(html);
    const $all = $('div').add($detached).add($detached.find('div'));

    expect($all.has('+ span').get()).toStrictEqual([$('.a')[0], $detached[0]]);
  });

  it('should support a nested :has() after a sibling combinator', () => {
    const $ = load(
      '<div id="outer"><div id="inner"></div><span><b></b></span></div>',
    );
    const $divs = $('div');

    expect($divs.has('+ span:has(> b)').get()).toStrictEqual([$('#outer')[0]]);
    expect($divs.has('~ span:not(:has(> b))')).toHaveLength(0);
  });
});
