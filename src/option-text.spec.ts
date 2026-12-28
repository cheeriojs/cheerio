import { describe, expect, it } from 'vitest';

import { load } from './index.js';
import * as slim from './slim.js';

describe('text of an option without a value', () => {
  it('should be the same for getters, setters and serializeArray()', () => {
    const $ = load(
      '<form><select name="fruit"><option>Other</option><option selected>\n  Red   Orange\n</option></select></form>',
    );
    const $option = $('option').eq(1);

    expect($option.attr('value')).toBe('Red Orange');
    expect($('select').val()).toBe('Red Orange');
    expect($('form').serializeArray()).toStrictEqual([
      { name: 'fruit', value: 'Red Orange' },
    ]);

    $('select').val('Other').val('Red Orange');
    expect($option.is(':selected')).toBe(true);
  });

  it('should include styles and MathML scripts, but no other scripts', () => {
    const $ = load(
      '<datalist><option>A<style>B</style><math><script>M</script></math><svg><script>S</script></svg><script>H</script>C</option></datalist>',
    );
    expect($('option').val()).toBe('ABMC');
  });

  it.each([
    ['cheerio', load],
    ['cheerio/slim', slim.load],
  ])('should leave out template contents in %s', (_, loadHtml) => {
    const $ = loadHtml(
      '<datalist><option>A<template>T</template>C</option></datalist>',
    );
    expect($('option').val()).toBe('AC');
  });

  it('should leave out text added to an image', () => {
    const $ = load('<datalist><option>A<img>C</option></datalist>');
    $('img').append('I');
    expect($('option').val()).toBe('AC');
  });
});
