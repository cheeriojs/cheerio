import { describe, expect, it } from 'vitest';

import { load } from '../index.js';

describe('.has with a selector', () => {
  it.each([
    ['', ''],
    ['  ', ''],
    // As in jQuery, `#a` contains the sibling of `#b`, and `#c` has none inside.
    ['+ i', 'a'],
    ['~ i', 'a'],
    [':scope > b', 'b'],
    ['u, + i', 'ac'],
  ])('should keep the elements that contain a match of %j', (selector, ids) => {
    const $ = load(
      '<div id="a"><div id="b"><b></b></div><i></i></div><div id="c"><u></u></div><i></i>',
    );
    const $kept = $('div').has(selector);

    expect(
      $kept
        .map((_, el) => $(el).attr('id'))
        .get()
        .join(''),
    ).toBe(ids);
  });

  it.each(['a), div:is(div', 'a), *, a\\'])(
    'should not let %s end the argument of :has()',
    (selector) => {
      const $ = load('<div></div>');
      expect(() => $('div').has(selector)).toThrow('Unmatched selector');
    },
  );

  it('should stop at the first match in a container', () => {
    let tested = 0;
    const $ = load('<ul><li></li><li></li></ul>', {
      pseudos: { counted: () => ++tested > 0 },
    });

    expect($('ul').has(':counted')).toHaveLength(1);
    expect(tested).toBe(1);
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
});
