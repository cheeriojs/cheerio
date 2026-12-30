import { describe, expect, it } from 'vitest';

import { load } from '../index.js';

describe('.val() on a select', () => {
  // Each select also has a last, enabled option with the value `z`.
  it.each<
    [
      name: string,
      options: string,
      attributes: string,
      value: string | string[] | undefined,
      xml?: boolean,
    ]
  >([
    [
      'a selected placeholder',
      '<option selected disabled value="">',
      '',
      undefined,
    ],
    [
      'the last of two choices',
      '<option selected value="a"><option selected value="b">',
      '',
      'b',
    ],
    [
      'a disabled last choice',
      '<option selected value="a"><option selected disabled value="b">',
      '',
      undefined,
    ],
    [
      'several choices',
      '<option selected="" disabled="" value="a"/><option selected="" value="b"/><option selected="" value="c"/>',
      ' multiple=""',
      ['b', 'c'],
      true,
    ],
    [
      'a disabled group',
      '<optgroup disabled><option selected value="a"></optgroup>',
      '',
      undefined,
    ],
    [
      'a default in a group',
      '<option disabled value=""><optgroup disabled><option value="a"></optgroup><optgroup><option value="b"></optgroup>',
      ' size="1.5"',
      'b',
    ],
    ['no choices', '<option value="a">', ' multiple', []],
    ['a list box', '<option value="a">', ' size="2"', undefined],
    ['an SVG option', '<svg><option selected value="a"/></svg>', '', 'z'],
    [
      'options that are not in the list',
      '<optgroup><optgroup><option selected="" value="a"/></optgroup></optgroup>' +
        '<datalist><option selected="" value="b"/></datalist>' +
        '<hr><option selected="" value="c"/></hr>' +
        '<template><option selected="" value="d"/></template>' +
        '<select><option selected="" value="e"/></select>',
      '',
      'z',
      true,
    ],
  ])('reads and serializes %s', (_, options, attributes, value, xml) => {
    const $ = load(`<form><select name="s"${attributes}></select></form>`, {
      xml,
    });
    // Added later, as parse5 drops an `<svg>` that it finds in a select.
    $('select').append(`${options}<option value="z"></option>`);

    expect($('select').val()).toStrictEqual(value);
    expect($('form').serializeArray()).toStrictEqual(
      [value ?? []].flat().map((item) => ({ name: 's', value: item })),
    );
  });

  it('selects the first of several options with the same value', () => {
    const $ = load(
      '<select><option value="a"><option disabled value="a"></select>',
    );
    expect($('select').val('a').val()).toBe('a');
  });

  it('sets a number on several selects', () => {
    const $ = load('<select><option value="1"></select>'.repeat(2));
    $('select').val(1 as never);
    expect($('option[selected]')).toHaveLength(2);
  });
});
