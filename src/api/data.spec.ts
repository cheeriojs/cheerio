import { describe, expect, it } from 'vitest';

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
