import { describe, expect, it } from 'vitest';

import { cheerio } from '../__fixtures__/fixtures.js';
import { load } from '../index.js';

describe('.data(map)', () => {
  it.each([
    ['foo', 'foo'],
    ['foo-bar', 'fooBar'],
  ])(
    'leaves out keys that the getter of %j removes, hides or adds',
    (name, key) => {
      const map: Record<PropertyKey, unknown> = {
        get [name]() {
          delete map['removed'];
          Object.defineProperty(map, 'hidden', { enumerable: false });
          map[Symbol('added')] = 'new';
          return 'new';
        },
        removed: 'new',
        hidden: 'new',
      };
      const $el = cheerio('<div>').data({ removed: 'old', hidden: 'old' });

      expect($el.data(map).data()).toStrictEqual({
        removed: 'old',
        hidden: 'old',
        [key]: 'new',
      });
    },
  );

  it('copies every key to the store selected before a getter runs', () => {
    const $el = cheerio('<div>');
    const original = $el.data();

    $el.data({
      get first() {
        $el.prop({ data: {} });
        return 1;
      },
      'a-1': 2,
    });

    expect(original).toStrictEqual({ first: 1, 'a-1': 2 });
    expect($el.data()).toStrictEqual({});
  });

  it('converts or defines keys that a getter makes enumerable', () => {
    const map: Record<string, unknown> = {
      get first() {
        Object.defineProperty(map, 'user-id', { enumerable: true });
        Object.defineProperty(map, '__proto__', { enumerable: true });
        return 1;
      },
    };
    Object.defineProperty(map, 'user-id', { value: 42, configurable: true });
    Object.defineProperty(map, '__proto__', { value: {}, configurable: true });
    const $el = cheerio('<div>').data(map);
    const data = $el.data();

    expect(Object.getPrototypeOf(data)).toBe(Object.prototype);
    expect(data).toStrictEqual({ first: 1, userId: 42, ['__proto__']: {} });
    expect($el.data('userId')).toBe(42);
  });

  it('keeps enumerable symbol keys next to camel-cased string keys', () => {
    const key = Symbol('key');
    const map = Object.defineProperty(
      { 'foo-bar': 1, [key]: 2 },
      Symbol('hidden'),
      { value: 3 },
    );
    const data = load('<div></div>')('div').data(map).data();

    expect(Reflect.ownKeys(data)).toStrictEqual(['fooBar', key]);
    expect(data).toStrictEqual({ fooBar: 1, [key]: 2 });
  });
});

describe('.data', () => {
  it('(hyphen key) : should read back values under either spelling of the key', () => {
    const $el = cheerio('<div data-foo-bar="markup">');

    $el.data('foo-bar', 'set');

    expect($el.data('foo-bar')).toBe('set');
    expect($el.data('fooBar')).toBe('set');
    expect($el.data()).toStrictEqual({ fooBar: 'set' });

    $el.data('fooBar', null);

    expect($el.data('foo-bar')).toBeNull();
    expect($el.data({ 'foo-bar': 'map' }).data('fooBar')).toBe('map');
  });

  it('(hyphen key) : should not add a second key when reading the markup', () => {
    const $el = cheerio('<div data-foo-bar="1">');

    expect($el.data('foo-bar')).toBe(1);
    expect($el.data()).toStrictEqual({ fooBar: 1 });
  });

  it('(key) : should only camelize a hyphen before a lower-case letter', () => {
    const values = { 'a-1': 1, b_c: 2, 'd.e': 3, 'F-G': 4 };
    const data = cheerio('<div>')
      .data({ ...values, 'A-b': 5, '-ms-foo': 6 })
      .data();

    expect(data).toStrictEqual({ ...values, AB: 5, MsFoo: 6 });
  });

  it('() : should use the same keys for the markup as for stored values', () => {
    const $el = cheerio('<div data-foo_bar="markup" data-a-1="1">');

    $el.data('foo-bar', 'set');

    expect($el.data()).toStrictEqual({
      fooBar: 'set',
      foo_bar: 'markup',
      'a-1': 1,
    });
  });
});
