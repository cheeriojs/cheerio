import { describe, expect, it } from 'vitest';

import { inputs } from '../__fixtures__/fixtures.js';
import { load } from '../index.js';

describe('.attr("value") on options', () => {
  it('(key) : should return undefined for option without value attribute', () => {
    const $ = load(inputs);
    const val = $('select#one-valueless option').eq(0).attr('value');
    expect(val).toBeUndefined();
  });
});

describe('.prop("value") on options', () => {
  it('("value") : should return the text of an option without a value', () => {
    const $ = load(inputs);
    expect($('#one-valueless option').prop('value')).toBe(
      'Option not selected',
    );
  });

  it('("value") : should return the text of an option whose attribs are null', () => {
    const $ = load(inputs);
    const $option = $('#one-valueless option[selected]').prop('attribs', null);

    expect($option.prop('value')).toBe('Option selected');
    expect($option.val()).toBe('Option selected');
  });

  it('("value") : should read a property set on the option itself', () => {
    const $ = load(inputs);
    const $option = $('#one-valueless option[selected]');
    Object.assign($option[0], { value: 'own' });

    expect($option.prop('value')).toBe('own');
    expect($('#one-valueless').val()).toBe('Option selected');
  });
});
