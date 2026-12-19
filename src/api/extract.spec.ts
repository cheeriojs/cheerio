import type { Element } from 'domhandler';
import { describe, expect, expectTypeOf, it } from 'vitest';
import * as fixtures from '../__fixtures__/fixtures.js';
import { load } from '../load-parse.js';
import type { StyleProp, TokenListProp } from './attributes.js';

interface RedSelObject {
  red: string | undefined;
  sel: string | undefined;
}

interface RedSelMultipleObject {
  red: string[];
  sel: string[];
}

describe('$.extract', () => {
  it('should return an empty object when no selectors are provided', () => {
    const $ = load(fixtures.eleven);
    const $root = $.root();

    expectTypeOf($root.extract({})).toEqualTypeOf<Record<never, never>>();
    const emptyExtract = $root.extract({});
    expect(emptyExtract).toStrictEqual({});
  });

  it('should return undefined for selectors that do not match any elements', () => {
    const $ = load(fixtures.eleven);
    const $root = $.root();

    expectTypeOf($root.extract({ foo: 'bar' })).toEqualTypeOf<{
      foo: string | undefined;
    }>();
    const simpleExtract = $root.extract({ foo: 'bar' });
    expect(simpleExtract).toStrictEqual({ foo: undefined });
  });

  it('should extract values for existing selectors', () => {
    const $ = load(fixtures.eleven);
    const $root = $.root();

    expectTypeOf($root.extract({ red: '.red' })).toEqualTypeOf<{
      red: string | undefined;
    }>();
    expect($root.extract({ red: '.red' })).toStrictEqual({ red: 'Four' });

    expectTypeOf(
      $root.extract({ red: '.red', sel: '.sel' }),
    ).toEqualTypeOf<RedSelObject>();
    expect($root.extract({ red: '.red', sel: '.sel' })).toStrictEqual({
      red: 'Four',
      sel: 'Three',
    });
  });

  it('should extract values using descriptor objects', () => {
    const $ = load(fixtures.eleven);
    const $root = $.root();

    expectTypeOf(
      $root.extract({
        red: { selector: '.red' },
        sel: { selector: '.sel' },
      }),
    ).toEqualTypeOf<RedSelObject>();
    expect(
      $root.extract({
        red: { selector: '.red' },
        sel: { selector: '.sel' },
      }),
    ).toStrictEqual({ red: 'Four', sel: 'Three' });
  });

  it('should extract multiple values for selectors', () => {
    const $ = load(fixtures.eleven);
    const $root = $.root();

    expectTypeOf(
      $root.extract({
        red: ['.red'],
        sel: ['.sel'],
      }),
    ).toEqualTypeOf<{ red: string[]; sel: string[] }>();
    const multipleExtract = $root.extract({
      red: ['.red'],
      sel: ['.sel'],
    });
    expectTypeOf(multipleExtract).toEqualTypeOf<RedSelMultipleObject>();
    expect(multipleExtract).toStrictEqual({
      red: ['Four', 'Five', 'Nine'],
      sel: ['Three', 'Nine', 'Eleven'],
    });
  });

  it('should extract custom properties specified by the user', () => {
    const $ = load(fixtures.eleven);
    const $root = $.root();

    // Literal descriptor values keep their precise string type.
    expectTypeOf(
      $root.extract({
        red: { selector: '.red', value: 'outerHTML' },
        sel: { selector: '.sel', value: 'tagName' },
      }),
    ).toEqualTypeOf<RedSelObject>();
    expect(
      $root.extract({
        red: { selector: '.red', value: 'outerHTML' },
        sel: { selector: '.sel', value: 'tagName' },
      }),
    ).toStrictEqual({ red: '<li class="red">Four</li>', sel: 'LI' });
  });

  it('should extract multiple custom properties for selectors', () => {
    const $ = load(fixtures.eleven);
    const $root = $.root();

    expectTypeOf(
      $root.extract({
        red: [{ selector: '.red', value: 'outerHTML' }],
      }),
    ).toEqualTypeOf<{ red: string[] }>();
    expect(
      $root.extract({
        red: [{ selector: '.red', value: 'outerHTML' }],
      }),
    ).toStrictEqual({
      red: [
        '<li class="red">Four</li>',
        '<li class="red">Five</li>',
        '<li class="red sel">Nine</li>',
      ],
    });
  });

  it('should extract values using custom extraction functions', () => {
    const $ = load(fixtures.eleven);
    const $root = $.root();

    expectTypeOf(
      $root.extract({
        red: {
          selector: '.red',
          value: (el, key) => `${key}=${$(el).text()}`,
        },
      }),
    ).toEqualTypeOf<{ red: string | undefined }>();
    expect(
      $root.extract({
        red: {
          selector: '.red',
          value: (el, key) => `${key}=${$(el).text()}`,
        },
      }),
    ).toStrictEqual({ red: 'red=Four' });
  });

  it('should correctly type check custom extraction functions returning non-string values', () => {
    const $ = load(fixtures.eleven);
    const $root = $.root();

    expectTypeOf(
      $root.extract({
        red: {
          selector: '.red',
          value: (el) => $(el).text().length,
        },
      }),
    ).toEqualTypeOf<{ red: number | undefined }>();
    expect(
      $root.extract({
        red: {
          selector: '.red',
          value: (el) => $(el).text().length,
        },
      }),
    ).toStrictEqual({ red: 4 });
  });

  it('should extract multiple values using custom extraction functions', () => {
    const $ = load(fixtures.eleven);
    const $root = $.root();

    expectTypeOf(
      $root.extract({
        red: [
          {
            selector: '.red',
            value: (el, key) => `${key}=${$(el).text()}`,
          },
        ],
      }),
    ).toEqualTypeOf<{ red: string[] }>();
    expect(
      $root.extract({
        red: [
          {
            selector: '.red',
            value: (el, key) => `${key}=${$(el).text()}`,
          },
        ],
      }),
    ).toStrictEqual({ red: ['red=Four', 'red=Five', 'red=Nine'] });
  });

  it('should preserve arrays returned by custom extraction functions', () => {
    const $ = load(fixtures.eleven);
    const extracted = $.extract({
      red: [
        {
          selector: '.red',
          value: (el, key) => [key, $(el).text()],
        },
      ],
    });

    expectTypeOf(extracted).toEqualTypeOf<{ red: string[][] }>();
    expect(extracted).toStrictEqual({
      red: [
        ['red', 'Four'],
        ['red', 'Five'],
        ['red', 'Nine'],
      ],
    });
  });

  it('should omit nullish callback results while keeping other falsy values', () => {
    const $ = load('<i></i><i></i><i></i><i></i><i></i>');
    const values = [null, undefined, 0, false, ''];
    let index = 0;

    expect(
      $.extract({ values: [{ selector: 'i', value: () => values[index++] }] }),
    ).toStrictEqual({ values: [0, false, ''] });
  });

  it('should extract nested objects based on selectors', () => {
    const $ = load(fixtures.eleven);
    const $root = $.root();

    expectTypeOf(
      $root.extract({
        section: {
          selector: 'ul:nth(1)',
          value: {
            red: '.red',
            sel: '.blue',
          },
        },
      }),
    ).toEqualTypeOf<{
      section: { red: string | undefined; sel: string | undefined } | undefined;
    }>();
    const subExtractObject = $root.extract({
      section: {
        selector: 'ul:nth(1)',
        value: {
          red: '.red',
          sel: '.blue',
        },
      },
    });
    expectTypeOf(subExtractObject).toEqualTypeOf<{
      section: RedSelObject | undefined;
    }>();
    expect(subExtractObject).toStrictEqual({
      section: {
        red: 'Five',
        sel: 'Seven',
      },
    });
  });

  it('should correctly type check nested objects returning non-string values', () => {
    const $ = load(fixtures.eleven);
    const $root = $.root();

    expectTypeOf(
      $root.extract({
        section: {
          selector: 'ul:nth(1)',
          value: {
            red: {
              selector: '.red',
              value: (el) => $(el).text().length,
            },
          },
        },
      }),
    ).toEqualTypeOf<{
      section: { red: number | undefined } | undefined;
    }>();
    expect(
      $root.extract({
        section: {
          selector: 'ul:nth(1)',
          value: {
            red: {
              selector: '.red',
              value: (el) => $(el).text().length,
            },
          },
        },
      }),
    ).toStrictEqual({
      section: {
        red: 4,
      },
    });
  });

  it('should handle missing href properties without errors (#4239)', () => {
    const $ = load(fixtures.eleven);
    expect<{ links: string[] }>(
      $.extract({ links: [{ selector: 'li', value: 'href' }] }),
    ).toStrictEqual({ links: [] });
  });

  it('should type htmlFor extraction as a possible token list', () => {
    const $ = load('<output for="a b"></output>');
    const result = $.extract({
      ids: { selector: 'output', value: 'htmlFor' },
    });
    expectTypeOf(result).toEqualTypeOf<{
      ids: string | TokenListProp | undefined;
    }>();
    // The token list serialises via toJSON to its attribute value.
    expect(JSON.stringify(result)).toBe('{"ids":"a b"}');
  });

  it('should type non-literal descriptor values as possible token lists', () => {
    const $ = load('<output for="a b"></output>');
    const value = 'htmlFor' as string;
    expectTypeOf(
      $.extract({ ids: { selector: 'output', value } }),
    ).toEqualTypeOf<{
      ids: string | TokenListProp | StyleProp | undefined;
    }>();
    const templated = 'htmlFor' as `html${string}`;
    expectTypeOf(
      $.extract({ ids: { selector: 'output', value: templated } }),
    ).toEqualTypeOf<{ ids: string | TokenListProp | undefined }>();
    expect(
      JSON.stringify($.extract({ ids: { selector: 'output', value } })),
    ).toBe('{"ids":"a b"}');
  });

  it('should type style and optional descriptor values precisely', () => {
    const $ = load('<output for="a b" style="color: red">text</output>');
    expectTypeOf(
      $.extract({ css: { selector: 'output', value: 'style' } }),
    ).toEqualTypeOf<{ css: string | StyleProp | undefined }>();

    const optionalHtmlFor: { selector: string; value?: 'htmlFor' } = {
      selector: 'output',
      value: 'htmlFor',
    };
    expectTypeOf($.extract({ ids: optionalHtmlFor })).toEqualTypeOf<{
      ids: string | TokenListProp | undefined;
    }>();

    const optionalString: { selector: string; value?: string } = {
      selector: 'output',
      value: 'htmlFor',
    };
    expectTypeOf($.extract({ ids: optionalString })).toEqualTypeOf<{
      ids: string | TokenListProp | StyleProp | undefined;
    }>();

    const optionalFn: {
      selector: string;
      value?: (el: Element) => number;
    } = { selector: 'output', value: () => 1 };
    expectTypeOf($.extract({ n: optionalFn })).toEqualTypeOf<{
      n: string | number | undefined;
    }>();

    const optionalNested: {
      selector: string;
      value?: { inner: string };
    } = { selector: 'output', value: { inner: 'output' } };
    expectTypeOf($.extract({ o: optionalNested })).toEqualTypeOf<{
      o: string | { inner: string | undefined } | undefined;
    }>();

    // No value key at all: the textContent default stays a string.
    expectTypeOf($.extract({ t: { selector: 'output' } })).toEqualTypeOf<{
      t: string | undefined;
    }>();
    expect($.extract({ t: { selector: 'output' } })).toStrictEqual({
      t: 'text',
    });
  });

  it('should ignore inherited properties of the map', () => {
    const $ = load(fixtures.eleven);
    const map = Object.create({ red: '.red' }) as Record<string, string>;
    expect($.extract(map)).toStrictEqual({});
  });
});
