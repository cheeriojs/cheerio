import type { Element } from 'domhandler';
import { describe, expect, it } from 'vitest';

import { fruits } from '../__fixtures__/fixtures.js';
import { type Cheerio, load } from '../index.js';

function setMap(
  $items: Cheerio<Element>,
  method: 'attr' | 'prop',
  map: Record<string, string>,
) {
  if (method === 'attr') $items.attr(map);
  else $items.prop(map);
}

describe('.attr() with names in another case', () => {
  it('(KEY) : should fold HTML attribute names on get', () => {
    const $ = load(fruits);
    expect($('#fruits').attr('ID')).toBe('fruits');

    const $svg = load('<svg fill="red"></svg>', { xml: { xmlMode: false } });
    expect($svg('svg').attr('FILL')).toBeUndefined();
  });

  it('(KEY, value) : should fold HTML attribute names on set', () => {
    const $ = load(fruits);
    const $fruits = $('#fruits').attr('ID', 'vegetables');
    expect($fruits.attr()).toEqual({ id: 'vegetables' });

    const $svg = load('<svg></svg>', { xml: { xmlMode: false } });
    const $el = $svg('svg').attr('viewBox', '0 0 1 1');
    expect($el.attr()).toEqual({ viewBox: '0 0 1 1' });
  });

  it('(KEY) : should resolve __PROTO__ to a parsed __proto__ attribute', () => {
    const $p = load('<p __proto__="old"></p>')('p');
    expect($p.attr('__PROTO__')).toBe('old');
    $p.attr('__PROTO__', 'new');
    expect(Object.entries($p[0].attribs)).toEqual([['__proto__', 'new']]);
    expect($p.removeAttr('__PROTO__')[0].attribs).toEqual({});
  });

  it('(KEY, function) : should ignore keys a cloned element only inherits', () => {
    // A clone's `attribs` is a plain object, which inherits these keys.
    const $p = load('<p></p>')('p').clone();
    $p.attr('CONSTRUCTOR', (_, value) => typeof value);
    $p.attr('__PROTO__', 'text');
    expect($p.attr()).toEqual({
      constructor: 'undefined',
      __PROTO__: 'text',
    });
  });

  it('(KEY, function) : should resolve HTML attribute names before calling the setter', () => {
    const $ = load(fruits);
    const $fruits = $('#fruits').attr('ID', (_, value) => `${value}!`);
    expect($fruits.attr()).toEqual({ id: 'fruits!' });

    // The callback adds the exact name, which is then the one to write.
    $fruits.attr('ID', function (_, value) {
      this.attribs['ID'] = 'exact';
      return `${value}!`;
    });
    expect($fruits.attr()).toEqual({ id: 'fruits!', ID: 'fruits!!' });

    const $svg = load('<svg fill="red"></svg>', { xml: { xmlMode: false } });
    const $el = $svg('svg').attr('FILL', () => 'blue');
    expect($el.attr()).toEqual({ fill: 'red', FILL: 'blue' });
  });

  it.each(['attr', 'prop'] as const)(
    '(map) : %s should fold the name that takes over a position',
    (method) => {
      const map: Record<string, string> = {
        get 'Data-A'() {
          delete map['Data-A'];
          return 'a';
        },
        'Data-B': 'b',
      };
      const $items = load('<p></p><p></p>')('p');
      setMap($items, method, map);
      expect($items.toArray().map((el) => el.attribs)).toEqual([
        { 'data-a': 'a', 'data-b': 'b' },
        { 'data-b': 'b' },
      ]);
    },
  );

  it.each(['attr', 'prop'] as const)(
    '(map) : %s should fold valid names on every element',
    (method) => {
      const $items = load('<p></p><p></p><p></p>')('p');
      // One element and several take separate loops.
      setMap($items.first(), method, { 'Data-A': 'x', 'A Hidden': 'y' });
      setMap($items.slice(1), method, { 'Data-A': 'x', 'A Hidden': 'y' });
      expect($items.toArray().map((el) => el.attribs)).toEqual([
        { 'data-a': 'x' },
        { 'data-a': 'x' },
        { 'data-a': 'x' },
      ]);
    },
  );
});

describe('.prop() with names in another case', () => {
  it.each([
    [
      '(key, value)',
      ($el: Cheerio<Element>) =>
        $el.prop('readOnly', false).prop('tabIndex', '2'),
    ],
    [
      '(map)',
      ($el: Cheerio<Element>) => $el.prop({ readOnly: false, tabIndex: '2' }),
    ],
    [
      '(key, function)',
      ($el: Cheerio<Element>) =>
        $el.prop('readOnly', () => false).prop('tabIndex', () => '2'),
    ],
  ])('%s : should resolve HTML attribute names as attr() does', (_, set) => {
    const $input = load('<input>')('input')
      .attr('readOnly', '')
      .attr('tabIndex', '1');
    expect($input.prop('readOnly')).toBe(true);
    expect($input.prop('tabIndex')).toBe('1');
    set($input);
    expect($input.attr()).toEqual({ tabindex: '2' });

    // Only parse5 marks `<svg>` as SVG; htmlparser2 leaves elements unmarked.
    for (const $svg of [
      load('<svg tabindex="1"></svg>')('svg'),
      load('<svg tabindex="1"></svg>', { xml: { xmlMode: false } })('svg'),
    ]) {
      expect($svg.prop('tabIndex')).toBeUndefined();
      set($svg);
      expect($svg.attr()).toEqual({ tabindex: '1', tabIndex: '2' });
    }
  });
});

describe('.removeAttr() with names in another case', () => {
  it('(KEY) : should remove regardless of case in HTML documents', () => {
    const $ = load(fruits);
    const $fruits = $('#fruits');
    expect($fruits.attr('id')).toBeDefined();
    $fruits.removeAttr('ID');
    expect($fruits.attr('id')).toBeUndefined();
  });

  it('(KEY) : should remove only a name stored as given', () => {
    const $div = load('<div id="y"></div>')('div');
    $div[0].attribs['ID'] = 'x';
    $div.removeAttr('ID');
    expect($div.attr()).toEqual({ id: 'y' });
    $div.removeAttr('ID');
    expect($div.attr()).toEqual({});
  });
});
