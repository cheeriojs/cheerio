import { describe, expect, it } from 'vitest';

import { cheerio } from '../__fixtures__/fixtures.js';

describe('.data', () => {
  it('should store foo-bar and fooBar under one key', () => {
    const $el = cheerio('<div data-foo-bar="1">');

    expect($el.data('foo-bar')).toBe(1);
    expect($el.data()).toStrictEqual({ fooBar: 1 });

    $el.data('foo-bar', 2);
    expect($el.data('foo-bar')).toBe(2);
    expect($el.data('fooBar')).toBe(2);
  });

  it('(map) : should only camelize a hyphen before a lower-case letter', () => {
    const values = { 'a-1': 1, b_c: 2, 'd.e': 3, 'F-G': 4 };
    const data = cheerio('<div>')
      .data({ ...values, 'A-b': 5, '-ms-foo': 6 })
      .data();

    expect(data).toStrictEqual({ ...values, AB: 5, MsFoo: 6 });
  });

  // `Object.assign()` checks each key when it copies it, and writes to one object.
  it('(map) : should copy a key that a getter reveals to the same store', () => {
    const $el = cheerio('<div>');
    const store = $el.data();
    const map = {
      get first() {
        Object.defineProperty(map, 'user-id', { enumerable: true });
        $el.prop({ data: {} });
        return 1;
      },
    };
    Object.defineProperty(map, 'user-id', { value: 2, configurable: true });

    $el.data(map);
    expect(store).toStrictEqual({ first: 1, userId: 2 });
  });
});
