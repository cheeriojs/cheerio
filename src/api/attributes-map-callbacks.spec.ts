import { describe, expect, it } from 'vitest';

import { load } from '../index.js';

describe('.attr(map) with function values', () => {
  it('(map) : function values should be called per element with index and old value', () => {
    const $items = load('<li id="a" title="one"></li><li id="b"></li>')('li');
    const calls: [string, number, string | undefined, string | undefined][] =
      [];
    $items.attr({
      title(index, value) {
        calls.push(['title', index, this.attribs['id'], value]);
        return `${value ?? 'none'}-${index}`;
      },
      'data-static': 'yes',
      // Reads the title just written: each element gets every entry in turn.
      id(index, value) {
        calls.push(['id', index, this.attribs['title'], value]);
        return null;
      },
    });
    expect(calls).toStrictEqual([
      ['title', 0, 'a', 'one'],
      ['id', 0, 'one-0', 'a'],
      ['title', 1, 'b', undefined],
      ['id', 1, 'none-1', 'b'],
    ]);
    expect($items.eq(0).attr('title')).toBe('one-0');
    expect($items.eq(1).attr('title')).toBe('none-1');
    expect($items.eq(0).attr('data-static')).toBe('yes');
    expect($items.eq(0).attr('id')).toBeUndefined();

    $items.eq(1).attr({ title: (index, value) => `${value}+${index}` });
    expect($items.eq(1).attr('title')).toBe('none-1+0');
  });

  it.each([1, 2])(
    '(map) : an inherited name should have no old value (%i elements)',
    (count) => {
      const $items = load('<p></p><p></p>')('p').slice(0, count).clone();
      const values: unknown[] = [];
      function record(_index: number, value?: string): undefined {
        values.push(value);
      }
      $items.attr({ constructor: record });
      $items.attr('constructor', record);
      expect(values).toStrictEqual(Array.from({ length: count * 2 }));
    },
  );

  it('should find the old value of an HTML attribute in any case', () => {
    const $p = load('<p id="a"></p>')('p');
    $p.attr({ ID: (_, id) => `${id}b` });
    expect($p.attr('id')).toBe('ab');
  });
});

describe('.prop(map) with function values', () => {
  it('(map) : function values should be called with index and old value', () => {
    const $inputs = load(
      '<input id="a" type="checkbox" checked><input id="b" type="checkbox">',
    )('input');
    const calls: [string, number, string | undefined, unknown][] = [];
    $inputs.prop({
      checked(index, value) {
        calls.push(['checked', index, this.attribs['id'], value]);
        return !value;
      },
      // Reads `checked` just written: each element gets every entry in turn.
      title(index, value) {
        calls.push(['title', index, this.attribs['checked'], value]);
        return `t-${index}`;
      },
    });
    expect(calls).toStrictEqual([
      ['checked', 0, 'a', true],
      ['title', 0, undefined, undefined],
      ['checked', 1, 'b', false],
      ['title', 1, '', undefined],
    ]);
    expect($inputs.eq(0).prop('checked')).toBe(false);
    expect($inputs.eq(1).prop('checked')).toBe(true);

    $inputs.eq(1).prop({
      title: (index, value) => `${value as string}+${index}`,
      // Index-only callbacks need no annotation.
      lang: (index) => `l-${index}`,
    });
    expect($inputs.eq(1).attr('title')).toBe('t-1+0');
    expect($inputs.eq(1).attr('lang')).toBe('l-0');
    /*
     * Element fields pass through getProp, so the old value can be an
     * array rather than a string or boolean.
     */
    const children: unknown[] = [];
    $inputs.eq(0).prop({
      children: (_index, value) => {
        children.push(value);
        return value;
      },
    });
    expect(children).toStrictEqual([[]]);
  });

  it.each(['<input>', '<input><input>'])(
    '(map) : function values should be written in the mode the callback leaves (%s)',
    (html) => {
      const $inputs = load(html, {})('input');
      $inputs.prop({
        checked() {
          $inputs.options.xmlMode = true;
          return false;
        },
      });
      // As with `prop(name, fn)`, XML mode stores `false` as a string.
      expect($inputs.first().attr('checked')).toBe('false');
      expect($inputs.last().attr('checked')).toBe('false');
    },
  );
});
