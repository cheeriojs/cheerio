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

    it('(prop, val): should hyphenate vendor-prefixed names', () => {
      const el = cheerio('<li>');
      el.css('WebkitTransform', 'none');
      el.css('msTransform', 'none');
      el.css('cssFloat', 'left');
      expect(el.attr('style')).toBe(
        '-webkit-transform: none; -ms-transform: none; float: left;',
      );
      expect(el.css('WebkitTransform')).toBe('none');
      expect(el.css('msTransform')).toBe('none');
    });

    it('(prop): should not convert names without a lower-to-upper transition', () => {
      const el = cheerio(
        '<li style="FONT-SIZE: 12px; font-Size: 10px; COLOR: red">',
      );
      expect(el.css('FONT-SIZE')).toBe('12px');
      expect(el.css('font-Size')).toBe('10px');
      expect(el.css('COLOR')).toBe('red');
      el.css('COLOR', 'blue');
      expect(el.attr('style')).toBe(
        'FONT-SIZE: 12px; font-Size: 10px; COLOR: blue;',
      );
      el.css('FONT-SIZE', '');
      expect(el.attr('style')).toBe('font-Size: 10px; COLOR: blue;');
    });

    it('(prop): should read declarations written in camelCase', () => {
      const el = cheerio('<li style="fontSize: 12px; backgroundColor: blue">');
      expect(el.css('fontSize')).toBe('12px');
      expect(el.css(['fontSize', 'backgroundColor'])).toStrictEqual({
        fontSize: '12px',
        backgroundColor: 'blue',
      });
    });

    it('(prop, val): should replace and clear camelCase declarations', () => {
      const el = cheerio('<li style="fontSize: 12px; color: red">');
      el.css('fontSize', '14px');
      expect(el.attr('style')).toBe('color: red; font-size: 14px;');

      const el2 = cheerio('<li style="fontSize: 12px; color: red">');
      el2.css('fontSize', '');
      expect(el2.attr('style')).toBe('color: red;');
    });

    it('(prop, fn): should pass the value of a camelCase declaration', () => {
      const el = cheerio('<li style="fontSize: 12px">');
      el.css('fontSize', (_i, old) => {
        expect(old).toBe('12px');
        return '14px';
      });
      expect(el.attr('style')).toBe('font-size: 14px;');
    });

    it('(prop, val): should not treat styleFloat as float', () => {
      const el = cheerio('<li>');
      el.css('styleFloat', 'left');
      expect(el.attr('style')).toBe('style-float: left;');
      expect(el.css('float')).toBeUndefined();
      expect(el.css('styleFloat')).toBe('left');
    });

    it('(prop, val): should hyphenate Opera-prefixed names', () => {
      const el = cheerio('<li style="-o-transform: rotate(1deg)">');
      expect(el.css('OTransform')).toBe('rotate(1deg)');
      el.css('OTransform', 'none');
      el.css('OTransition', 'all 1s');
      expect(el.attr('style')).toBe(
        '-o-transform: none; -o-transition: all 1s;',
      );
    });

    it('(prop, val): should clear camelCase declarations by hyphenated name', () => {
      const el = cheerio('<li style="fontSize: 12px; color: red">');
      expect(el.css('font-size')).toBe('12px');
      el.css('font-size', '');
      expect(el.attr('style')).toBe('color: red;');
      expect(el.css('fontSize')).toBeUndefined();

      const el2 = cheerio('<li style="fontSize: 12px; color: red">');
      el2.css('font-size', '14px');
      expect(el2.attr('style')).toBe('color: red; font-size: 14px;');
    });

    it('(prop, val): should not convert all-uppercase names starting with O', () => {
      const el = cheerio('<li style="OPACITY: 1; ORDER: 2">');
      expect(el.css('OPACITY')).toBe('1');
      el.css('OPACITY', '0.5');
      el.css('OVERFLOW', 'hidden');
      expect(el.attr('style')).toBe(
        'OPACITY: 0.5; ORDER: 2; OVERFLOW: hidden;',
      );
      // Opera camelCase names still hyphenate with the vendor dash.
      el.css('OTransform', 'none');
      expect(el.css('OTransform')).toBe('none');
      expect(el.attr('style')).toContain('-o-transform: none;');
    });

    it('(prop): should prefer the requested spelling on reads', () => {
      const el = cheerio('<li style="font-size: 12px; fontSize: 14px">');
      expect(el.css('fontSize')).toBe('14px');
      expect(el.css('font-size')).toBe('12px');
      expect(el.css(['fontSize', 'font-size'])).toStrictEqual({
        fontSize: '14px',
        'font-size': '12px',
      });
    });

    it('(prop, val): should not alias ms- names to the -ms- camelCase form', () => {
      const el = cheerio('<li style="msTransform: none; color: red">');
      /*
       * `msTransform` is the camelCase form of `-ms-transform`, not of
       * `ms-transform`, so the latter must not read or clear it.
       */
      expect(el.css('ms-transform')).toBeUndefined();
      el.css('ms-transform', '');
      expect(el.attr('style')).toBe('msTransform: none; color: red;');
      el.css('-ms-transform', '');
      expect(el.attr('style')).toBe('color: red;');
    });

    it('(prop, val): should leave hyphenated names unchanged', () => {
      const el = cheerio('<li style="font-sIze: 1px">');
      expect(el.css('font-sIze')).toBe('1px');
      el.css('font-sIze', '2px');
      expect(el.attr('style')).toBe('font-sIze: 2px;');
      el.css('font-sIze', '');
      expect(el.attr('style')).toBe('');
    });

    it('(prop, val): should map lowercase vendor names to prefixed names', () => {
      const el = cheerio(
        '<li style="-webkit-transform: none; -moz-transform: none">',
      );
      expect(el.css('webkitTransform')).toBe('none');
      expect(el.css('mozTransform')).toBe('none');
      el.css('webkitTransform', 'rotate(1deg)');
      el.css('mozTransform', 'rotate(2deg)');
      expect(el.attr('style')).toBe(
        '-webkit-transform: rotate(1deg); -moz-transform: rotate(2deg);',
      );
      el.css('webkitTransform', '');
      el.css('-moz-transform', '');
      expect(el.attr('style')).toBe('');

      const el2 = cheerio(
        '<li style="webkitTransform: none; mozTransform: none; color: red">',
      );
      expect(el2.css('-webkit-transform')).toBe('none');
      expect(el2.css('-moz-transform')).toBe('none');
      el2.css('-webkit-transform', '');
      el2.css('-moz-transform', '');
      expect(el2.attr('style')).toBe('color: red;');
    });

    it('(prop, val): should read and clear capitalized vendor declarations', () => {
      const el = cheerio(
        '<li style="WebkitTransform: none; MozTransform: none; ' +
          'MsTransform: none; color: red">',
      );
      expect(el.css('-webkit-transform')).toBe('none');
      expect(el.css('webkitTransform')).toBe('none');
      expect(el.css(['-moz-transform', '-ms-transform'])).toStrictEqual({
        '-moz-transform': 'none',
        '-ms-transform': 'none',
      });
      el.css('-webkit-transform', (_i, old) => {
        expect(old).toBe('none');
        return 'rotate(1deg)';
      });
      expect(el.attr('style')).not.toContain('WebkitTransform');
      expect(el.css('-webkit-transform')).toBe('rotate(1deg)');
      el.css('-moz-transform', '');
      el.css('msTransform', '');
      expect(el.attr('style')).toBe(
        'color: red; -webkit-transform: rotate(1deg);',
      );

      const el2 = cheerio('<li style="WebkitTransform: none; color: red">');
      el2.css('webkitTransform', 'rotate(2deg)');
      expect(el2.attr('style')).toBe(
        'color: red; -webkit-transform: rotate(2deg);',
      );

      // Clearing through either spelling removes the legacy key.
      for (const prop of ['-webkit-transform', 'webkitTransform']) {
        const legacy = cheerio(
          '<li style="WebkitTransform: none; color: red">',
        );
        expect(legacy.css([prop])).toStrictEqual({ [prop]: 'none' });
        legacy.css(prop, '');
        expect(legacy.attr('style')).toBe('color: red;');
      }
    });

    it('(prop, val): should not hyphenate PascalCase names into vendor names', () => {
      /*
       * Only capitalized vendor names (`WebkitTransform`) take a leading
       * dash. A PascalCase name that worked before (`FontSize`) must keep
       * its exact spelling instead of becoming the bogus `-font-size`.
       */
      const el = cheerio('<li style="FontSize: 9px; color: red">');
      expect(el.css('FontSize')).toBe('9px');
      el.css('FontSize', '12px');
      expect(el.attr('style')).toBe('FontSize: 12px; color: red;');
      expect(el.css('font-size')).toBeUndefined();
      el.css('BackgroundColor', 'blue');
      expect(el.attr('style')).toContain('BackgroundColor: blue;');
      el.css('FontSize', '');
      expect(el.attr('style')).not.toContain('FontSize');
    });

    it('(prop): should not alias names that do not round-trip', () => {
      const el = cheerio('<li style="font-Size: 10px; color: red">');
      expect(el.css('font--size')).toBeUndefined();
      el.css('font--size', '');
      expect(el.attr('style')).toBe('font-Size: 10px; color: red;');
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
    });
  });
});
