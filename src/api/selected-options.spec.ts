import { describe, expect, it } from 'vitest';

import { load } from '../index.js';

// In XML: options that don't belong to the select around them.
const otherOptions = [
  '<optgroup><optgroup>$</optgroup></optgroup>',
  '<datalist>$</datalist>',
  '<hr>$</hr>',
  '<template>$</template>',
  '<select>$</select>',
]
  .join('')
  .replaceAll('$', '<option selected="" value="2"/><option value="1"/>');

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
    ['options that are not in the list', otherOptions, '', 'z', true],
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

  it.each([
    [
      'the first match',
      '<option value="1"/><option disabled="" value="1"/>',
      's=1&s=1',
      '11',
    ],
    [
      'a disabled first match',
      '<option disabled="" value="1"/><option value="1"/>',
      '',
      '11',
    ],
    [
      'only its own options',
      `${otherOptions}<option selected="" value="0"/><option value="1"/>`,
      's=1&s=1',
      '222221222221',
    ],
  ])('sets %s, in each of two selects', (_, options, query, selected) => {
    const select = `<select name="s">${options}</select>`;
    const $ = load(`<form>${select}${select}</form>`, { xml: true });
    // A number also works, although the types only allow strings.
    $('form > select').val(1 as never);
    expect($('form').serialize()).toBe(query);
    const values = $('option[selected]').map((_, el) => el.attribs['value']);
    expect(values.get().join('')).toBe(selected);
  });
});
