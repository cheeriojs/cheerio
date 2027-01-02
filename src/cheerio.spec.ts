import type { AnyNode, Element } from 'domhandler';
import { parseDocument } from 'htmlparser2';
import { describe, expect, it } from 'vitest';

import { cheerio, food, fruits, noscript } from './__fixtures__/fixtures.js';
import type { Cheerio } from './index.js';

declare module './index.js' {
  interface Cheerio<T> {
    myPlugin(...args: unknown[]): {
      context: Cheerio<T>;
      args: unknown[];
    };
    foo(this: void): void;
  }
}

function testAppleSelect($apple: ArrayLike<Element>) {
  expect($apple).toHaveLength(1);
  const apple = $apple[0];
  expect(apple.parentNode).toHaveProperty('tagName', 'ul');
  expect(apple.prev).toBeNull();
  expect((apple.next as Element).attribs).toHaveProperty('class', 'orange');
  expect(apple.childNodes).toHaveLength(1);
  expect(apple.childNodes[0]).toHaveProperty('data', 'Apple');
}

describe('cheerio', () => {
  it.each([null, undefined, ''])('cheerio(%j) should be empty', (value) => {
    expect(cheerio(value as never)).toHaveLength(0);
  });

  it('cheerio(selector) with no context or root should be empty', () => {
    expect(cheerio('.h2')).toHaveLength(0);
    expect(cheerio('#fruits')).toHaveLength(0);
  });

  it('cheerio(node) : should override previously-loaded nodes', () => {
    const $ = cheerio.load('<div><span></span></div>');
    const spanNode = $('span')[0];
    const $span = $(spanNode);
    expect($span[0]).toBe(spanNode);
  });

  it('should be able to create html without a root or context', () => {
    expect(cheerio('<h2>').get()).toMatchObject([{ tagName: 'h2' }]);
  });

  it.each([
    { name: 'markup', select: () => cheerio('.apple', fruits) },
    { name: 'a node', select: () => cheerio('.apple', cheerio(fruits)[0]) },
    {
      name: 'an array of nodes',
      select: () => cheerio('.apple', cheerio(fruits).toArray()),
    },
    { name: 'a root', select: () => cheerio('.apple', null, fruits) },
  ])('should be able to select .apple inside $name', ({ select }) => {
    testAppleSelect(select());
  });

  it('should select only elements inside given context (Issue #193)', () => {
    const $ = cheerio.load(food);
    expect($('li', $('#fruits'))).toHaveLength(3);
  });

  it('should not create a top-level node', () => {
    const $elem = cheerio('* div', '<div>');
    expect($elem).toHaveLength(0);
  });

  it('should select first element cheerio(:first)', () => {
    const $elem = cheerio('li:first', fruits);
    expect($elem.attr('class')).toBe('apple');

    const $filtered = cheerio('li', fruits).filter(':even');
    expect($filtered).toHaveLength(2);
  });

  it('(extended Array) should not interfere with prototype methods (issue #119)', () => {
    const extended: AnyNode[] = [];
    Object.assign(extended, {
      find: () => undefined,
      children: () => undefined,
      each: () => undefined,
    });
    const $empty = cheerio(extended);
    const $plain = cheerio([]);

    expect($empty.find).toBe($plain.find);
    expect($empty.children).toBe($plain.children);
    expect($empty.each).toBe($plain.each);
  });

  it('cheerio.html(null) should return a "" string', () => {
    expect(cheerio.html(null as never)).toBe('');
  });

  it('should set html(number) as a string', () => {
    const $elem = cheerio('<div>');
    $elem.html(123 as never);
    expect($elem.text()).toBeTypeOf('string');
  });

  it('should set text(number) as a string', () => {
    const $elem = cheerio('<div>');
    $elem.text(123 as never);
    expect($elem.text()).toBeTypeOf('string');
  });

  describe('.load', () => {
    it('should generate selections as proper instances', () => {
      const $ = cheerio.load(fruits);

      expect($('.apple')).toBeInstanceOf($);
    });

    // Issue #1092
    it('should handle a character `)` in `:contains` selector', () => {
      const result = cheerio.load('<p>)aaa</p>')(
        String.raw`:contains('\)aaa')`,
      );
      expect(result).toHaveLength(3);
      expect(result.first().prop('tagName')).toBe('HTML');
      expect(result.eq(1).prop('tagName')).toBe('BODY');
      expect(result.last().prop('tagName')).toBe('P');
    });

    it('should be able to filter down using the context', () => {
      const $ = cheerio.load(fruits);
      const apple = $('.apple', 'ul');
      const lis = $('li', 'ul');

      expect(apple).toHaveLength(1);
      expect(lis).toHaveLength(3);
    });

    it('should preserve root content', () => {
      const $ = cheerio.load(fruits);
      // Root should not be overwritten
      const el = $('<div></div>');
      expect(Object.is(el, el._root)).toBe(false);
      // Query has to have results
      expect($('li', 'ul')).toHaveLength(3);
    });

    it('should allow loading a pre-parsed DOM', () => {
      const dom = parseDocument(food).children;
      const $ = cheerio.load(dom);

      expect($('ul')).toHaveLength(3);
    });

    it('should allow loading a single element', () => {
      const el = parseDocument(food).children[0];
      const $ = cheerio.load(el);

      expect($('ul')).toHaveLength(3);
    });

    it('should render xml in html() when options.xml = true', () => {
      const $ = cheerio.load('<MixedCase ATTRIBUTE=""></MixedCase>', {
        xml: true,
      });

      expect($('MixedCase').get(0)).toHaveProperty('tagName', 'MixedCase');
      expect($.html()).toBe('<MixedCase ATTRIBUTE=""/>');
    });

    it('should render xml in html() when options.xml = true passed to html()', () => {
      const $ = cheerio.load('<MixedCase ATTRIBUTE=""></MixedCase>');

      expect($('MixedCase')).toHaveLength(1);
      // Since parsing done without xml flag, all tags converted to lowercase
      expect($.html()).toBe(
        '<html><head></head><body><mixedcase attribute=""></mixedcase></body></html>',
      );
      expect($.html({ xml: true })).toBe(
        '<html><head/><body><mixedcase attribute=""/></body></html>',
      );
    });

    it('should respect options on the element level', () => {
      const html = '<b>&copy;</b>';

      expect(
        cheerio
          .load(html, { xml: { decodeEntities: false } })('b')
          .html(),
      ).toBe('&copy;');
      expect(cheerio.load(html)('b').html()).toBe('©');
    });

    it('should keep selection options in derived selections', () => {
      const $ = cheerio.load('', { xml: { xmlMode: false } });
      const x = $('<x/>', null, undefined, { xml: true });
      expect(x.clone().toString()).toBe('<x/>');
      const y = $('<y/>', null, undefined, { xmlMode: true });
      expect(y.clone().toString()).toBe('<y/>');
    });

    describe('prototype extensions', () => {
      it('should honor extensions defined on `prototype` property', () => {
        const $ = cheerio.load('<div>');

        ($.prototype as Cheerio<AnyNode>).myPlugin = function (
          ...args: unknown[]
        ) {
          return {
            context: this,
            args,
          };
        };

        const $div = $('div');

        expect($div.myPlugin).toBeTypeOf('function');
        expect($div.myPlugin().context).toBe($div);
        expect($div.myPlugin(1, 2, 3).args).toStrictEqual([1, 2, 3]);
      });

      it('should honor extensions defined on `fn` property', () => {
        const $ = cheerio.load('<div>');
        $.fn.myPlugin = function (...args: unknown[]) {
          return {
            context: this,
            args,
          };
        };

        const $div = $('div');

        expect($div.myPlugin).toBeTypeOf('function');
        expect($div.myPlugin().context).toBe($div);
        expect($div.myPlugin(1, 2, 3).args).toStrictEqual([1, 2, 3]);
      });

      it('should isolate extensions between loaded functions', () => {
        const $a = cheerio.load('<div>');
        const $b = cheerio.load('<div>');

        ($a.prototype as Cheerio<AnyNode>).foo = () => {
          /* Ignore */
        };

        expect($b('div').foo).toBeUndefined();
      });
    });
  });

  describe('parse5 options', () => {
    // Should parse noscript tags only with false option value
    it('{scriptingEnabled: ???}', () => {
      // The content of noscript is only parsed with an explicit `false`
      const parsed = cheerio.load(noscript, { scriptingEnabled: false });
      expect(
        parsed('noscript')
          .contents()
          .get()
          .map((el) => el.type),
      ).toStrictEqual(['comment', 'tag']);

      for (const val of [undefined, null, 0, '', true]) {
        const $ = cheerio.load(noscript, { scriptingEnabled: val as never });
        expect($('noscript').contents().get()).toMatchObject([
          { type: 'text' },
        ]);
      }
    });

    // Should contain location data only with truthful option value
    it('{sourceCodeLocationInfo: ???}', () => {
      // Location data should not be present
      for (const val of [undefined, null, 0, false, '']) {
        const options = { sourceCodeLocationInfo: val as never };
        const result = cheerio.load(noscript, options)('noscript');
        expect(result).toHaveLength(1);
        expect(result[0]).not.toHaveProperty('sourceCodeLocation');
      }

      // Location data should be present
      for (const val of [true, 1, 'test']) {
        const options = { sourceCodeLocationInfo: val as never };
        const result = cheerio.load(noscript, options)('noscript');
        expect(result).toHaveLength(1);
        expect(result[0]).toHaveProperty('sourceCodeLocation');
        expect(result[0].sourceCodeLocation).toBeTypeOf('object');
      }
    });
  });
});
