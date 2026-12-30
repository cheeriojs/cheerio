import type { Element } from 'domhandler';
import { describe, expect, it } from 'vitest';

import { load } from '../index.js';

// One element and several take different paths.
describe.each([1, 2])('functions in a map, for %i element(s)', (count) => {
  it('.attr() should call them with the index and the old value', () => {
    const $items = load('<li id="a"></li><li id="b"></li>')('li')
      .slice(0, count)
      // A clone's record inherits `constructor`, which is no attribute.
      .clone();
    const calls: unknown[] = [];

    $items.attr({
      ID(index, value) {
        calls.push([index, this, value]);
        return `${value}${index}`;
      },
      constructor(this: Element, _index: number, value?: string): undefined {
        // Reads the ID just written: each element gets every entry in turn.
        calls.push([this.attribs['id'], value]);
      },
    });

    expect(calls).toStrictEqual(
      [
        [0, $items[0], 'a'],
        ['a0', undefined],
        [1, $items[1], 'b'],
        ['b1', undefined],
      ].slice(0, 2 * count),
    );
  });

  it('.prop() should call them with the index and the old value', () => {
    const $inputs = load(
      '<input type="checkbox" checked><input type="checkbox">',
    )('input').slice(0, count);
    const calls: unknown[] = [];

    $inputs.prop({
      checked(index, value) {
        calls.push([index, this, value]);
        return !value;
      },
      // Callbacks need no annotation.
      lang: (index) => `l${index}`,
    });

    expect(calls).toStrictEqual(
      [
        [0, $inputs[0], true],
        [1, $inputs[1], false],
      ].slice(0, count),
    );
    expect($inputs.eq(0).prop('checked')).toBe(false);
    expect($inputs.last().attr('lang')).toBe(`l${count - 1}`);
  });

  it('.prop() should write values in the mode the function leaves', () => {
    const $inputs = load('<input><input>', {})('input').slice(0, count);

    $inputs.prop({
      checked() {
        $inputs.options.xmlMode = true;
        return false;
      },
    });

    // As with `prop(name, fn)`, XML mode stores `false` as a string.
    expect($inputs.eq(0).attr('checked')).toBe('false');
  });
});
