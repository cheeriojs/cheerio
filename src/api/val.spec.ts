import { describe, expect, it } from 'vitest';

import { load } from '../index.js';

describe('.val() on a select with disabled options', () => {
  it.each([
    ['<select name="s"><option selected disabled value="">', undefined],
    [
      '<select name="s"><optgroup disabled><option selected value="a">',
      undefined,
    ],
    [
      '<select name="s" multiple><option selected disabled value="a"><option selected value="b">',
      ['b'],
    ],
  ])('leaves them out of %s', (select, value) => {
    // A redefined `:enabled` has no effect.
    const $ = load(select, { pseudos: { enabled: '*' } });
    expect($('select').val()).toStrictEqual(value);
    expect($('select').serializeArray()).toStrictEqual(
      (value ?? []).map((item) => ({ name: 's', value: item })),
    );
  });
});

describe('.val(value) on mixed form controls', () => {
  it('sets values according to each form control type in a mixed selection', () => {
    const $ = load(
      '<input value="old"><textarea>old</textarea><select><option value="old">old</option><option value="new">new</option></select>',
    );
    const controls = $('input, textarea, select');
    expect(controls.val('new')).toBe(controls);
    expect(controls.toArray().map((element) => $(element).val())).toStrictEqual(
      ['new', 'new', 'new'],
    );
    expect($('textarea').attr('value')).toBeUndefined();
    expect($('select').attr('value')).toBeUndefined();
  });

  it.each([null, {}])(
    'keeps the input setter for %o in a mixed selection',
    (value) => {
      const $ = load(
        '<input value="old"><select multiple value="old"><option selected>old</option></select>',
      );
      const controls = $('input, select');
      // @ts-expect-error JavaScript callers can pass other values.
      expect(controls.val(value)).toBe(controls);
      expect($('select').attr('value')).toBe($('input').attr('value'));
      expect($('option').is('[selected]')).toBe(true);
    },
  );

  it('sets values when the selection starts with a non-element node', () => {
    const $ = load(
      '<div>text<input value="old"><textarea>old</textarea></div>',
    );
    const nodes = $('div').contents().toArray();
    nodes.length += 1;
    const controls = $(nodes);
    expect(controls.val('new')).toBe(controls);
    expect($('input').val()).toBe('new');
    expect($('textarea').val()).toBe('new');
  });

  it('returns the Cheerio instance when setting a value on a non-control element', () => {
    const $ = load('<div>hello</div>');
    const $div = $('div');
    expect($div.val('ignored')).toBe($div);
    expect($div.val(['a', 'b'])).toBe($div);
    expect($div.val()).toBeUndefined();
    expect($div.attr('value')).toBeUndefined();
  });
});
