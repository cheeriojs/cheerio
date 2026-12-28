import { describe, expect, it } from 'vitest';

import { cheerio } from '../__fixtures__/fixtures.js';
import { load } from '../index.js';

describe('.data(map)', () => {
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

    expect(cheerio('<div>').data(values).data()).toStrictEqual(values);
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

  it('() : should keep a `__proto__` attribute as a value', () => {
    const $el = cheerio('<div data-__proto__=\'{"a":1}\' data-b="2">');
    const data = $el.data();

    expect(Object.keys(data)).toStrictEqual(['__proto__', 'b']);
    expect(Object.getPrototypeOf(data)).toBe(Object.prototype);
    expect(data).not.toHaveProperty('a');
    expect($el.data('__proto__')).toStrictEqual({ a: 1 });
  });
});
