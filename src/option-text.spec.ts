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

  it('should include text that code adds to a template', () => {
    const $ = load(
      '<template class="wrapper"></template><form><select name="fruit"><option selected>A<template>T</template></option></select></form>',
    );
    $('option template').append('B');
    $('option').wrapInner('.wrapper');
    expect($('form').serializeArray()).toStrictEqual([
      { name: 'fruit', value: 'AB' },
    ]);
  });

  it('should include text from an inserted document', () => {
    const $ = load('<datalist><option>A</option></datalist>');
    $('option').append(load('<b> B   C </b>', null, false).root());
    expect($('option').val()).toBe('A B C');
  });

  it('should leave out text added to an image', () => {
    const $ = load('<datalist><option>A<img>C</option></datalist>');
    $('img').append('I');
    expect($('option').val()).toBe('AC');
  });

  it('should strip and collapse ASCII whitespace while keeping NBSP', () => {
    const $select = load(
      '<select><option>\n  first\n</option><option selected> second \t option&nbsp;</option></select>',
    )('select');
    expect($select.val()).toBe('second option\u{A0}');
    expect($select.find('option').eq(0).val()).toBe('first');
    expect($select.find('option').eq(0).prop('value')).toBe('first');
  });

  it('should keep whitespace in XML mode', () => {
    const $select = load(
      '<select><option selected>\n  a   b\n</option></select>',
      { xml: true },
    )('select');
    expect($select.val()).toBe('\n  a   b\n');
  });

  it('should exclude script descendants from valueless option values', () => {
    const $ = load(
      '<form><select name="fruit"><option>Other</option><option selected></option></select></form>',
    );
    const $option = $('option')
      .eq(1)
      .append(
        ' A<script>ignored</script><span> B<svg><script>ignored</script><text> C </text></svg></span><style> D </style> &nbsp;',
      );
    const value = 'A B C D \u{A0}';

    expect($option.attr('value')).toBe(value);
    expect($option.prop('value')).toBe(value);
    expect($option.val()).toBe(value);
    expect($('select').val()).toBe(value);
    expect($('form').serializeArray()).toStrictEqual([
      { name: 'fruit', value },
    ]);
    $('select').val(value);
    expect($('option[selected]')[0]).toBe($option[0]);
    expect($option.find('script')).toHaveLength(2);
  });

  it('should include CDATA text in valueless option values', () => {
    const $ = load(
      '<select><option selected> A<![CDATA[ B ]]> C </option></select>',
      { xml: { xmlMode: false, recognizeCDATA: true } },
    );
    expect($('select').val()).toBe('A B C');
    $('select').val('A B C');
    expect($('option[selected]')).toHaveLength(1);
  });

  it('should preserve script text in XML option values', () => {
    const $ = load(
      '<select><option selected> A<script> B </script> C </option></select>',
      { xml: true },
    );
    expect($('select').val()).toBe(' A B  C ');
    $('select').val(' A B  C ');
    expect($('option[selected]')).toHaveLength(1);
  });

  it('should match a valueless option exactly in XML mode', () => {
    const $select = load('<select><option>\n  a   b\n</option></select>', {
      xml: true,
    })('select');
    $select.val('a b');
    expect($select.find('option[selected]')).toHaveLength(0);
    $select.val('\n  a   b\n');
    expect($select.find('option[selected]')).toHaveLength(1);
  });
});
