import type { Element } from 'domhandler';
import { beforeEach, describe, expect, it } from 'vitest';
import { cheerio, mixedText } from '../__fixtures__/fixtures.js';
import { type Cheerio, load } from '../index.js';

describe('$(...)', () => {
  describe('.css', () => {
    it('(prop): should return a css property value', () => {
      const el = cheerio('<li style="hai: there">');
      expect(el.css('hai')).toBe('there');
    });

    it('folds only ASCII names and respects priority across cases', () => {
      const el = cheerio(
        '<li style="Color: red !important; color: blue; bac\u{212A}ground: green">',
      );
      expect(el.css(['COLOR'])).toStrictEqual({ COLOR: 'red !important' });
      expect(el.css('background')).toBeUndefined();
    });

    it('(prop): should not return inherited Object.prototype members', () => {
      const el = cheerio('<li style="color: red">');
      expect(el.css('constructor')).toBeUndefined();
      expect(el.css('toString')).toBeUndefined();
      expect(el.css(['constructor', 'color'])).toStrictEqual({ color: 'red' });
    });

    it('(prop, fn): should pass undefined for an unset prototype-named property', () => {
      const el = cheerio('<li style="color: red">');
      let seen: unknown = 'unset';
      el.css('valueOf', (_i, old) => {
        seen = old;
        return 'x';
      });
      expect(seen).toBeUndefined();
    });

    it('(prop, value): should keep a style property named __proto__', () => {
      const el = cheerio('<li style="color: red">');
      el.css('__proto__', 'q');
      expect(el.attr('style')).toBe('color: red; __proto__: q;');
      expect(el.css('__proto__')).toBe('q');
      expect(el.css()).toStrictEqual({ color: 'red', ['__proto__']: 'q' });
      expect(el.css(['__proto__', 'color'])).toStrictEqual({
        color: 'red',
        ['__proto__']: 'q',
      });
    });

    it('([prop1, prop2]): should return the specified property values as an object', () => {
      const el = cheerio(
        '<li style="margin: 1px; padding: 2px; color: blue;">',
      );
      expect(el.css(['margin', 'color'])).toStrictEqual({
        margin: '1px',
        color: 'blue',
      });
    });

    it('(prop): should match property names case-insensitively', () => {
      const el = cheerio('<li style="Color: blue; --Main-Color: red">');
      expect(el.css('color')).toBe('blue');
      expect(el.css('COLOR')).toBe('blue');
      expect(el.css(['color'])).toStrictEqual({ color: 'blue' });
      expect(el.css('--Main-Color')).toBe('red');
      expect(el.css('--main-color')).toBeUndefined();
      el.css('COLOR', 'green');
      expect(el.attr('style')).toBe('--Main-Color: red; color: green;');
    });

    it('(prop, val): should set a css property', () => {
      const el = cheerio('<li style="margin: 0;"></li><li></li>');
      el.css('color', 'red');
      expect(el.attr('style')).toBe('margin: 0; color: red;');
      expect(el.eq(1).attr('style')).toBe('color: red;');
    });

    it('(prop, val) : should skip text nodes', () => {
      const $text = load(mixedText);
      const $body = $text($text('body')[0].children);

      $body.css('test', 'value');

      expect($text('body').html()).toBe(
        '<a style="test: value;">1</a>TEXT<b style="test: value;">2</b>',
      );
    });

    it('(prop, ""): should unset a css property', () => {
      const el = cheerio('<li style="padding: 1px; margin: 0;">');
      el.css('padding', '');
      expect(el.attr('style')).toBe('margin: 0;');
    });

    it('(any, val): should ignore unsupported prop types', () => {
      const el = cheerio('<li style="padding: 1px;">');
      el.css(123 as never, 'test');
      expect(el.attr('style')).toBe('padding: 1px;');
    });

    it('(prop): should not mangle embedded urls', () => {
      const el = cheerio(
        '<li style="background-image:url(http://example.com/img.png);">',
      );
      expect(el.css('background-image')).toBe(
        'url(http://example.com/img.png)',
      );
    });

    it('(prop): should ignore blank properties', () => {
      const el = cheerio('<li style=":#ccc;color:#aaa;">');
      expect(el.css()).toStrictEqual({ color: '#aaa' });
    });

    it('(prop): should ignore blank values', () => {
      const el = cheerio('<li style="color:;position:absolute;">');
      expect(el.css()).toStrictEqual({ position: 'absolute' });
    });

    it('(prop): should return undefined for unmatched elements', () => {
      const $ = load('<li style="color:;position:absolute;">');
      expect($('ul').css('background-image')).toBeUndefined();
    });

    it('(prop): should return undefined for unmatched styles', () => {
      const el = cheerio('<li style="color:;position:absolute;">');
      expect(el.css('margin')).toBeUndefined();
    });

    describe('(prop, function):', () => {
      let $el: Cheerio<Element>;
      beforeEach(() => {
        const $ = load(
          '<div style="margin: 0px;"></div><div style="margin: 1px;"></div><div style="margin: 2px;">',
        );
        $el = $('div');
      });

      it('should iterate over the selection', () => {
        let count = 0;
        $el.css('margin', function (idx, value) {
          expect(idx).toBe(count);
          expect(value).toBe(`${count}px`);
          expect(this).toBe($el[count]);
          count++;
          return;
        });
        expect(count).toBe(3);
      });

      it('should set each attribute independently', () => {
        const values = ['4px', '', undefined];
        $el.css('margin', (idx) => values[idx]);
        expect($el.eq(0).attr('style')).toBe('margin: 4px;');
        expect($el.eq(1).attr('style')).toBe('');
        expect($el.eq(2).attr('style')).toBe('margin: 2px;');
      });
    });

    it('(obj): should set each key and val', () => {
      const el = cheerio('<li style="padding: 0;"></li><li></li>');
      el.css({ foo: 0 } as never);
      expect(el.eq(0).attr('style')).toBe('padding: 0; foo: 0;');
      expect(el.eq(1).attr('style')).toBe('foo: 0;');
    });

    describe('parser', () => {
      it('should allow any whitespace between declarations', () => {
        const el = cheerio('<li style="one \t:\n 0;\n two \f\r:\v 1">');
        expect(el.css(['one', 'two', 'five'])).toStrictEqual({
          one: '0',
          two: '1',
        });
      });

      it('should add malformed values to previous field (#1134)', () => {
        const el = cheerio(
          '<button style="background-image: url(data:image/png;base64,iVBORw0KGgo)"></button>',
        );
        expect(el.css('background-image')).toStrictEqual(
          'url(data:image/png;base64,iVBORw0KGgo)',
        );
      });

      it('should compare priority after assembling a semicolon value', () => {
        const el = cheerio(
          '<li style="background-image: url(old.png) !important; background-image: url(data:image/png;base64,AAAA) !important">',
        );
        expect(el.css('background-image')).toBe(
          'url(data:image/png;base64,AAAA) !important',
        );
      });

      it('should allow a comment after !important', () => {
        const el = cheerio(
          '<li style="color: red !important /* keep */; color: blue">',
        );
        expect(el.css('color')).toBe('red !important /* keep */');
      });

      it('moves an updated property to its last declaration position', () => {
        const el = cheerio(
          '<li style="Margin: 1px; margin-left: 2px; margin: 3px">',
        );
        el.css('color', 'red');
        expect(el.attr('style')).toBe(
          'margin-left: 2px; margin: 3px; color: red;',
        );
      });

      it('moves a set property to the end of the style', () => {
        const el = cheerio('<li style="margin-left: 1px; margin: 2px">');
        el.css('MARGIN-LEFT', '3px');
        expect(el.attr('style')).toBe('margin: 2px; margin-left: 3px;');
      });

      it('keeps comment markers inside quoted values', () => {
        const el = cheerio(
          '<li style=\'Content: "/*" !important /* keep */; content: "fallback"\'>',
        );
        expect(el.css('content')).toBe('"/*" !important /* keep */');
      });

      it('matches an escaped custom property name', () => {
        const el = cheerio(
          String.raw`<li style="\--Theme: red; color: var(--Theme)">`,
        );
        expect(el.css('--Theme')).toBe('red');
        el.css('padding', '0');
        expect(el.attr('style')).toBe(
          '--Theme: red; color: var(--Theme); padding: 0;',
        );
        const hex = cheerio(String.raw`<li style="\2d-Foo: red">`);
        expect(hex.css('--Foo')).toBe('red');
      });

      it('folds escaped non-custom property names', () => {
        const el = cheerio(String.raw`<li style="c\olor: red">`);
        expect(el.css('COLOR')).toBe('red');
        const hex = cheerio(String.raw`<li style="\63 olor: blue">`);
        expect(hex.css('color')).toBe('blue');
      });

      it('ignores a leading comment before a custom property name', () => {
        const el = cheerio(
          '<li style="/* theme */ --Theme: red; color: var(--Theme)">',
        );
        expect(el.css('--Theme')).toBe('red');
        el.css('padding', '0');
        expect(el.attr('style')).toBe(
          '--Theme: red; color: var(--Theme); padding: 0;',
        );
      });

      it('ignores comment markers inside an unquoted url', () => {
        const el = cheerio(
          '<li style="Background: url(/*) !important; background: none">',
        );
        el.css('padding', '0');
        expect(el.attr('style')).toBe(
          'background: url(/*) !important; padding: 0;',
        );
      });

      it('does not treat an escaped quote as opening a string', () => {
        const el = cheerio(
          String.raw`<li style='background-image: url(a\"b.png) !important /* keep */; background-image: url(fallback.png)'>`,
        );
        expect(el.css('background-image')).toBe(
          String.raw`url(a\"b.png) !important /* keep */`,
        );
      });

      it('does not treat an escaped exclamation mark as a priority', () => {
        const el = cheerio(
          String.raw`<li style="--x: literal\!important; --x: blue">`,
        );
        expect(el.css('--x')).toBe('blue');
      });

      it('keeps escaped punctuation escaped when serializing', () => {
        const el = cheerio(String.raw`<li style="x\3b color: red">`);
        el.css('padding', '0');
        expect(el.attr('style')).toBe(String.raw`x\3b color: red; padding: 0;`);
      });

      it('recognizes an escaped important identifier', () => {
        const el = cheerio(
          String.raw`<li style="Color: red !impor\74 ant; color: blue">`,
        );
        expect(el.css('color')).toBe(String.raw`red !impor\74 ant`);
      });

      it('uses CSS whitespace when trimming names', () => {
        const el = cheerio('<li style="\\63\u00a0olor: red">');
        expect(el.css('color')).toBeUndefined();
        const plain = cheerio('<li style="color: blue">');
        expect(plain.css('\u00a0color')).toBeUndefined();
      });

      it('keeps an unterminated url in one piece', () => {
        const value = 'url('.repeat(50);
        const el = cheerio(`<li style="--x: ${value}">`);
        expect(el.css('--x')).toBe(value);
      });

      it('does not treat an escaped space as the important keyword', () => {
        const el = cheerio(
          String.raw`<li style="color: red !important\20; color: blue">`,
        );
        expect(el.css('color')).toBe('blue');
      });

      it('keeps a leading digit escaped when serializing', () => {
        const el = cheerio(String.raw`<li style="\31 foo: red">`);
        el.css('padding', '0');
        expect(el.attr('style')).toBe(String.raw`\31 foo: red; padding: 0;`);
      });

      it('escapes non-ASCII whitespace in serialized names', () => {
        const el = cheerio(String.raw`<li style="--Theme\a0: red">`);
        el.css('padding', '0');
        expect(el.attr('style')).toBe(
          String.raw`--Theme\a0 : red; padding: 0;`,
        );
      });

      it('finds the declaration colon outside comments', () => {
        const el = cheerio('<li style="/* theme: dark */ color: red">');
        el.css('padding', '0');
        expect(el.attr('style')).toBe('color: red; padding: 0;');
      });
    });
  });
});
