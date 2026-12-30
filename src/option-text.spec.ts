import { describe, expect, it } from 'vitest';

import { type CheerioOptions, load } from './index.js';

describe('text of an option without a value', () => {
  it.each([
    [{}, 'A B', ' A  B '],
    [{ xml: true }, ' A  B ', 'A B'],
  ])(
    'should be the same for getters, setters and serializeArray() with %j',
    (options, value, otherSpelling) => {
      const $ = load(
        '<form><select name="letters"><option>C</option><option selected> A  B </option></select></form>',
        options,
      );
      const $option = $('option').eq(1);

      expect($option.attr('value')).toBe(value);
      expect($option.prop('value')).toBe(value);
      expect($('select').val()).toBe(value);
      expect($('form').serializeArray()).toStrictEqual([
        { name: 'letters', value },
      ]);

      $('select').val(otherSpelling);
      expect($option.is(':selected')).toBe(false);
      $('select').val(value);
      expect($option.is(':selected')).toBe(true);
    },
  );

  const htmlparser2 = { xml: { xmlMode: false, recognizeCDATA: true } };

  it.each<[string, string, string, CheerioOptions?]>([
    ['collapse ASCII whitespace only', '\n A \t B\nC&nbsp; ', 'A B C\u{A0}'],
    [
      'include styles and MathML scripts, but no other scripts',
      'A<style>B</style><math><script>M</script></math><svg><script>S</script></svg><script>H</script>C',
      'ABMC',
    ],
    ['leave out templates', 'A<template>T</template>C', 'AC'],
    // Here, the contents of a template are its children.
    ['leave out templates', 'A<template>T</template>C', 'AC', htmlparser2],
    ['include CDATA', 'A<![CDATA[ B ]]>C', 'A B C', htmlparser2],
    ['include scripts', 'A<script>B</script>C', 'ABC', { xml: true }],
  ])('should %s: %s', (_, html, text, options) => {
    const $ = load(`<datalist><option>${html}</option></datalist>`, options);
    expect($('option').val()).toBe(text);
  });

  it('should include text that code adds, except to an image', () => {
    const $ = load(
      '<datalist><option>A<template>T</template><img></option></datalist>',
    );
    $('option template').append('B');
    $('img').append('I');
    $('option').append(load('<b> C</b>', null, false).root());
    expect($('option').val()).toBe('AB C');
  });
});
