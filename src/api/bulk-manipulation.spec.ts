import type { Element } from 'domhandler';
import { describe, expect, it } from 'vitest';

import { load } from '../index.js';

/**
 * Count how often the children of an element are read by index.
 *
 * @param element - The element to watch.
 * @returns A function that gives the number of reads so far.
 */
function countReads(element: Element): () => number {
  let reads = 0;
  element.children = new Proxy(element.children, {
    get(target, key, receiver) {
      if (typeof key === 'string' && String(Number(key)) === key) reads++;
      return Reflect.get(target, key, receiver) as unknown;
    },
  });
  return () => reads;
}

describe('moving and removing many nodes', () => {
  it.each(['append', 'html', 'remove'] as const)(
    '%s should not search the old parent for each node',
    (method) => {
      for (const reverse of [false, true]) {
        const $ = load(`<ul>${'<li></li>'.repeat(1000)}</ul><div></div>`);
        const source = $('ul')[0];
        const nodes = $('li').get();
        if (reverse) nodes.reverse();
        const parent = method === 'remove' ? null : $('div')[0];
        const reads = countReads(source);

        if (method === 'remove') $(nodes).remove();
        else $('div')[method]($(nodes));

        // Searching for each node takes 1,000,000 reads.
        expect(reads()).toBeLessThan(100_000);
        expect(source.children).toHaveLength(0);
        for (const [i, node] of nodes.entries()) {
          expect(node.parent).toBe(parent);
          expect(node.prev).toBe(parent && (nodes[i - 1] ?? null));
          expect(node.next).toBe(parent && (nodes[i + 1] ?? null));
        }
      }
    },
  );

  it('should not read all children of a parent that loses its last 40', () => {
    const $ = load(`<ul>${'<li></li>'.repeat(1000)}\n</ul>`.repeat(20));
    const last = $('li:nth-last-child(-n + 40)');
    const reads = $('ul').get().map(countReads);

    last.remove();

    for (const count of reads) expect(count()).toBeLessThan(500);
    expect($('li')).toHaveLength(20 * 960);
  });

  // 12 nodes leave one at a time. Of 999 in reverse order, most leave in one pass.
  it.each([
    ['before', 12],
    ['after', 12],
    ['before', 999],
    ['after', 999],
  ] as const)(
    '%s should move %i nodes within their parent',
    (method, count) => {
      const $ = load('<i></i>'.repeat(1000), null, false);
      const root = $.root()[0];
      const all = [...root.children];
      const target = all[994];
      // Nodes from both sides of the target, the last child among them.
      const moved = all.filter((node) => node !== target).slice(-count);
      moved.reverse();
      const kept = all.filter((node) => !moved.includes(node));
      kept.splice(
        kept.indexOf(target) + (method === 'after' ? 1 : 0),
        0,
        ...moved,
      );

      $(target)[method](moved);

      expect(root.children).toHaveLength(1000);
      for (const [i, node] of root.children.entries()) {
        expect(node).toBe(kept[i]);
        expect(node.parent).toBe(root);
        expect(node.prev).toBe(kept[i - 1] ?? null);
        expect(node.next).toBe(kept[i + 1] ?? null);
      }
    },
  );
});

describe('inserting 150,000 nodes', () => {
  const nodes = '<x></x>'.repeat(150_000);

  it('append() should take them with other content', () => {
    const $ = load(`<div></div><section>${nodes}</section><i></i>`);
    $('div').append($('x'), $('i'));
    expect($('div').children()).toHaveLength(150_001);
    expect($('section').children()).toHaveLength(0);
    expect($('div')[0].lastChild).toBe($('i')[0]);
  });

  it('replaceWith() should put them in the place of the element', () => {
    const $ = load(`<div></div><section>${nodes}</section><i></i>`);
    $('section').replaceWith($('section').contents());
    expect($('body').children()).toHaveLength(150_002);
    expect($('body > x')).toHaveLength(150_000);
    expect($('body')[0].lastChild).toBe($('i')[0]);
  });

  it.each(['insertAfter', 'insertBefore'] as const)(
    '%s() should return them',
    (method) => {
      const $ = load(`<div></div><section>${nodes}</section>`);
      const inserted = $('x')[method]('div');
      expect(inserted).toHaveLength(150_000);
      expect($('body > x')).toHaveLength(150_000);
      expect($('section').children()).toHaveLength(0);
      expect($('body')[0].lastChild).toBe($('section')[0]);
    },
  );
});
