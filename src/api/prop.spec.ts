import { describe, expect, it } from 'vitest';

import { load } from '../index.js';

describe(".prop('data') after .data()", () => {
  const html = '<object data="a.swf" data-id="7"></object>';

  it('should get the attribute, not the values of .data()', () => {
    const $object = load(html)('object');
    $object.data('id');
    expect($object.prop('data')).toBe('a.swf');

    const $div = load('<div></div>')('div').data('key', 'value');
    expect($div.prop('data')).toBeUndefined();
  });

  it('should set the attribute and keep the values of .data()', () => {
    const $object = load(html)('object').data('key', 'value');
    $object.prop('data', 'b.swf');
    expect($object.attr('data')).toBe('b.swf');
    expect($object.data()).toEqual({ id: 7, key: 'value' });
  });

  it('should pass the attribute to a function', () => {
    const $object = load(html)('object').data('key', 'value');
    $object.prop('data', (_, value) => `/${value}`);
    expect($object.attr('data')).toBe('/a.swf');
    expect($object.data('key')).toBe('value');
  });
});
