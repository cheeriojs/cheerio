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
      expect(el.attr('style')).toBe('--Main-Color: red; COLOR: green;');
    });

    it('folds only ASCII names', () => {
      const el = cheerio('<li style="Color: red; bac\u{212A}ground: green">');
      expect(el.css(['COLOR'])).toStrictEqual({ COLOR: 'red' });
      expect(el.css('background')).toBeUndefined();
    });

    it('reads the last declaration in any spelling', () => {
      const el = cheerio('<li style="top: 1px; Top: 2px; top: 3px">');
      expect(el.css(['top', 'TOP'])).toStrictEqual({ top: '3px', TOP: '3px' });
      expect(el.css()).toStrictEqual({ top: '3px', Top: '2px' });
      el.css('Top', (_i, old) => `calc(${old} + 1px)`);
      expect(el.attr('style')).toBe('Top: calc(3px + 1px);');
    });

    it('moves a property set in another spelling to the end of the style', () => {
      const el = cheerio(
        '<li style="margin-left: 1px; Margin-Left: 2px; margin: 3px">',
      );
      el.css('margin-left', '4px');
      expect(el.attr('style')).toBe('margin: 3px; margin-left: 4px;');
    });

    it('(prop, ""): should unset every spelling', () => {
      const el = cheerio('<li style="top: 1px; Top: 2px; margin: 0">');
      el.css('TOP', '');
      expect(el.attr('style')).toBe('margin: 0;');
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

      it('should keep a change that the function makes to the style', () => {
        const $ = load('<li style="color: red; top: 1px">');
        $('li').css('color', function () {
          $(this).css({ height: '5px', top: '' });
          return 'blue';
        });
        expect($('li').attr('style')).toBe('color: blue; height: 5px;');
      });

      it('should leave the style as written if there is no value', () => {
        const el = cheerio('<li style="Color:red;color:blue"></li><li></li>');
        el.css('color', () => undefined);
        expect(el.eq(0).attr('style')).toBe('Color:red;color:blue');
        expect(el.eq(1).attr('style')).toBeUndefined();
      });
    });

    it('(obj): should set each key and val', () => {
      const el = cheerio('<li style="padding: 0;"></li><li></li>');
      el.css({ foo: 0 } as never);
      expect(el.eq(0).attr('style')).toBe('padding: 0; foo: 0;');
      expect(el.eq(1).attr('style')).toBe('foo: 0;');
    });

    it('(prop): should accept camelCase property names', () => {
      const el = cheerio(
        '<li style="font-size: 12px; background-color: blue; --myColor: red">',
      );
      expect(el.css('fontSize')).toBe('12px');
      expect(el.css('backgroundColor')).toBe('blue');
      expect(el.css(['fontSize', 'background-color'])).toStrictEqual({
        fontSize: '12px',
        'background-color': 'blue',
      });
      // Custom properties are case-sensitive and are not converted.
      expect(el.css('--myColor')).toBe('red');
      expect(el.css('--my-color')).toBeUndefined();
    });

    it('(prop, val): should write camelCase names hyphenated', () => {
      const el = cheerio('<li style="font-size: 12px">');
      el.css('fontSize', '14px');
      el.css('backgroundColor', 'blue');
      el.css({ marginTop: '1px' });
      expect(el.attr('style')).toBe(
        'font-size: 14px; background-color: blue; margin-top: 1px;',
      );
      el.css('fontSize', '');
      expect(el.attr('style')).toBe('background-color: blue; margin-top: 1px;');
    });

    it('(prop, fn): should pass the current value for a camelCase name', () => {
      const el = cheerio('<li style="font-size: 12px">');
      el.css('fontSize', (_i, old) => {
        expect(old).toBe('12px');
        return '14px';
      });
      expect(el.attr('style')).toBe('font-size: 14px;');
    });

    it.each([
      ['WebkitTransform', '-webkit-transform'],
      ['webkitTransform', '-webkit-transform'],
      ['MozTransform', '-moz-transform'],
      ['mozTransform', '-moz-transform'],
      ['MsTransform', '-ms-transform'],
      ['msTransform', '-ms-transform'],
      ['overflowX', 'overflow-x'],
      ['zIndex', 'z-index'],
      ['vTextAnchor', 'v-text-anchor'],
      ['msoLineHeightRule', 'mso-line-height-rule'],
      ['cssFloat', 'float'],
    ])('should treat %s as %s', (prop, name) => {
      const el = cheerio(`<li style="${name}: a; color: red">`);
      expect(el.css(prop)).toBe('a');
      el.css(prop, 'b');
      expect(el.attr('style')).toBe(`${name}: b; color: red;`);
    });

    it.each(['coLOR', 'rX', 'cY', 'FontSize', 'baCKground-color'])(
      'should write %s as it is',
      (prop) => {
        const el = cheerio('<li>').css(prop, 'red');
        expect(el.attr('style')).toBe(`${prop}: red;`);
        expect(el.css(prop.toLowerCase())).toBe('red');
      },
    );

    it.each([
      ['rx', 'rX'],
      ['color', 'cOLOR'],
    ])('should find %s as %s in a style', (prop, name) => {
      const style = `${prop}: 1; ${name}: 2; top: 0`;
      const el = cheerio(`<li style="${style}">`);
      expect(el.css(prop)).toBe('2');
      expect(el.css(['top', prop])).toStrictEqual({ top: '0', [prop]: '2' });
      el.css(prop, (_i, old) => `${old}3`);
      expect(el.attr('style')).toBe(`top: 0; ${prop}: 23;`);
      el.attr('style', style).css(prop, '');
      expect(el.attr('style')).toBe('top: 0;');
    });

    it('should not take fontsize for font-size', () => {
      const el = cheerio('<li style="fontsize: 1px">');
      expect(el.css('font-size')).toBeUndefined();
      expect(el.css(['fontSize'])).toStrictEqual({});
      el.css('fontSize', '2px');
      expect(el.attr('style')).toBe('fontsize: 1px; font-size: 2px;');
    });

    it('should treat a camelCase name in the style as another spelling', () => {
      const style = 'font-size: 1px; fontSize: 2px; color: red';
      const el = cheerio(`<li style="${style}">`);
      expect(el.css(['fontSize', 'font-size'])).toStrictEqual({
        fontSize: '2px',
        'font-size': '2px',
      });
      el.css('fontSize', (_i, old) => `calc(${old} + 1px)`);
      expect(el.attr('style')).toBe('color: red; font-size: calc(2px + 1px);');
      el.attr('style', style).css('font-size', '');
      expect(el.attr('style')).toBe('color: red;');
    });

    describe('parser', () => {
      it('should allow any whitespace between declarations', () => {
        const el = cheerio('<li style="one \t:\n 0;\n two \f\r:\v 1">');
        expect(el.css(['one', 'two', 'five'])).toStrictEqual({
          one: '0',
          two: '1',
        });
      });

      it.each([
        {
          name: 'inside a quoted url() argument (#5410)',
          style: `background:url("data:image/svg+xml;utf8,<svg fill='rgb(0,0,0)' xmlns='http://www.w3.org/2000/svg'/>"); color: red`,
          expected: {
            background: `url("data:image/svg+xml;utf8,<svg fill='rgb(0,0,0)' xmlns='http://www.w3.org/2000/svg'/>")`,
            color: 'red',
          },
        },
        {
          name: 'inside double-quoted strings',
          style: 'content: "a; b: c"; width: 1px',
          expected: { content: '"a; b: c"', width: '1px' },
        },
        {
          name: 'inside single-quoted strings',
          style: "content: 'a; b: c'; width: 1px",
          expected: { content: "'a; b: c'", width: '1px' },
        },
        {
          name: 'at escaped quotes inside strings',
          style: String.raw`content: 'it\'s; a: b'; width: 1px`,
          expected: { content: String.raw`'it\'s; a: b'`, width: '1px' },
        },
        {
          name: 'at escaped CRLF newlines inside strings',
          style: 'content: "a\\\r\n; b: c"; color: red',
          expected: { content: '"a\\\r\n; b: c"', color: 'red' },
        },
        {
          name: 'after hex escapes ending in a newline inside strings',
          style: 'content: "a\\41\n; b: c"; color: red',
          expected: { content: '"a\\41\n; b: c"', color: 'red' },
        },
        {
          name: 'after hex escapes ending in CRLF inside strings',
          style: 'content: "a\\41\r\n; b: c"; color: red',
          expected: { content: '"a\\41\r\n; b: c"', color: 'red' },
        },
        {
          name: 'inside comments',
          style: 'color: red /* a; b: c */; width: 1px',
          expected: { color: 'red /* a; b: c */', width: '1px' },
        },
        {
          name: 'inside a function whose name ends in url',
          style: 'background: myurl(a /* ) */; b: c); color: red',
          expected: { background: 'myurl(a /* ) */; b: c)', color: 'red' },
        },
        {
          name: 'inside a function named 1url',
          style: String.raw`background: \31 url(a /* ) */; b: c); color: red`,
          expected: {
            background: String.raw`\31 url(a /* ) */; b: c)`,
            color: 'red',
          },
        },
        {
          name: 'inside a function named x:url',
          style: String.raw`background: x\:url(a /* ) */; b: c); color: red`,
          expected: {
            background: String.raw`x\:url(a /* ) */; b: c)`,
            color: 'red',
          },
        },
        {
          name: 'inside parentheses after the hash token #url',
          style: 'background: #url(a /* ) */; b: c); color: red',
          expected: { background: '#url(a /* ) */; b: c)', color: 'red' },
        },
        {
          name: 'inside parentheses after the at-keyword @url',
          style: 'background: @url(a /* ) */; b: c); color: red',
          expected: { background: '@url(a /* ) */; b: c)', color: 'red' },
        },
        {
          name: 'inside a function named --url after an escaped <',
          style: String.raw`background: \<!--url(a /* ) */; b: c); color: red`,
          expected: {
            background: String.raw`\<!--url(a /* ) */; b: c)`,
            color: 'red',
          },
        },
        {
          name: 'inside a function named \u{FFFD}url (a NUL)',
          style: 'background: \0\\75rl(a /* ) */; b: c); color: red',
          expected: { background: '\0\\75rl(a /* ) */; b: c)', color: 'red' },
        },
        {
          name: 'inside unquoted url() arguments, which have no comments',
          style: 'background: URL(a/*; b: c); color: red',
          expected: { background: 'URL(a/*; b: c)', color: 'red' },
        },
        {
          name: 'inside unquoted url() arguments with an escaped name',
          style: String.raw`background: \75r\6c(a/*; b: c); color: red`,
          expected: {
            background: String.raw`\75r\6c(a/*; b: c)`,
            color: 'red',
          },
        },
        {
          name: 'inside url() after an escaped backslash',
          style: String.raw`background: \\:\75rl(a/*; b: c); color: red`,
          expected: {
            background: String.raw`\\:\75rl(a/*; b: c)`,
            color: 'red',
          },
        },
        {
          name: 'inside url() after an escaped backslash and <!--',
          style: String.raw`background: \\<!--url(a/*; b: c); color: red`,
          expected: {
            background: String.raw`\\<!--url(a/*; b: c)`,
            color: 'red',
          },
        },
        {
          name: 'at escapes inside unquoted url() arguments',
          style: String.raw`background: url(a\)/*; b: c); color: red`,
          expected: { background: String.raw`url(a\)/*; b: c)`, color: 'red' },
        },
        {
          name: 'at escaped semicolons',
          style: String.raw`content: \;; width: 1px`,
          expected: { content: String.raw`\;`, width: '1px' },
        },
        {
          name: 'inside parentheses',
          style: 'x: f(a; b: c); color: red',
          expected: { x: 'f(a; b: c)', color: 'red' },
        },
        {
          name: 'inside nested parentheses',
          style: 'x: f(g(a); b: c); color: red',
          expected: { x: 'f(g(a); b: c)', color: 'red' },
        },
      ])('should not split declarations $name', ({ style, expected }) => {
        const el = cheerio('<div></div>').attr('style', style);
        expect(el.css(Object.keys(expected))).toStrictEqual(expected);
        // Setting another property writes these declarations back unchanged.
        const declarations = Object.entries(expected).map(
          ([prop, value]) => `${prop}: ${value};`,
        );
        expect(el.css('top', '0').attr('style')).toBe(
          `${declarations.join(' ')} top: 0;`,
        );
      });

      it('should read url() after <!-- as a URL token', () => {
        const el = cheerio('<div></div>').attr(
          'style',
          '--x:<!--url(foo/*bar);color:red',
        );
        expect(el.css('color')).toBe('red');
        expect(el.css('--x', '0').attr('style')).toBe('--x: 0; color: red;');
      });

      it.each([
        ['an unquoted url()', `url(data:image/png;base64,${'A'.repeat(1e7)})`],
        ['commas', ','.repeat(1e7)],
      ])('should read 10 million characters of %s', (_, value) => {
        const el = cheerio('<div></div>').attr(
          'style',
          `--x:${value};color:red;--y:";color:blue"`,
        );
        expect(el.css('color')).toBe('red');
      });

      it.each([
        ['name of 10 million characters', `""${'A'.repeat(1e7)}`],
        ['string with 10 million escapes', `"${String.raw`\"`.repeat(1e7)}"`],
      ])('should not throw for a %s', (_, value) => {
        const el = cheerio('<div></div>').attr(
          'style',
          `--x:${value};color:red`,
        );
        expect(el.css('color')).toBe('red');
      });

      it('should end a string at an unescaped newline', () => {
        // Pins that an unterminated string does not swallow later declarations.
        const el = cheerio('<div></div>').attr(
          'style',
          'content: "a\n; color: red',
        );
        expect(el.css('color')).toBe('red');
      });

      it('should add malformed values to previous field (#1134)', () => {
        const el = cheerio(
          '<button style="background-image: url(data:image/png;base64,iVBORw0KGgo)"></button>',
        );
        expect(el.css('background-image')).toBe(
          'url(data:image/png;base64,iVBORw0KGgo)',
        );
      });
    });
  });
});
