import type { Element } from 'domhandler';
import { beforeEach, describe, expect, expectTypeOf, it } from 'vitest';
import {
  cheerio,
  chocolates,
  food,
  fruits,
  inputs,
  mixedText,
  script,
  vegetables,
} from '../__fixtures__/fixtures.js';
import { type Cheerio, type CheerioAPI, load } from '../index.js';
import { load as loadSlim } from '../slim.js';
import type { TokenListProp } from './attributes.js';

function withClass(attr: string) {
  return cheerio(`<div class="${attr}"></div>`);
}

describe('$(...)', () => {
  describe('.attr', () => {
    let $: CheerioAPI;

    beforeEach(() => {
      $ = load(fruits);
    });

    it('() : should get all the attributes', () => {
      const attrs = $('ul').attr();
      expect(attrs).toHaveProperty('id', 'fruits');
    });

    it('(invalid key) : invalid attr should get undefined', () => {
      const attr = $('.apple').attr('lol');
      expect(attr).toBeUndefined();
    });

    it('(valid key) : valid attr should get value', () => {
      const cls = $('.apple').attr('class');
      expect(cls).toBe('apple');
    });

    it('(valid key) : valid attr should get name when boolean', () => {
      const attr = $('<input name=email autofocus>').attr('autofocus');
      expect(attr).toBe('autofocus');
    });

    it('(key, value) : should set one attr', () => {
      const $pear = $('.pear').attr('id', 'pear');
      expect($('#pear')).toHaveLength(1);
      expect($pear).toBeInstanceOf($);
    });

    it('(key, value) : should set multiple attr', () => {
      const $el = cheerio('<div></div> <div></div>').attr(
        'class',
        'pear',
      ) as Cheerio<Element>;

      expect($el[0].attribs).toHaveProperty('class', 'pear');
      expect($el[1].attribs).toBeUndefined();
      expect($el[2].attribs).toHaveProperty('class', 'pear');
    });

    it('(key, value) : should return an empty object for an empty object', () => {
      const $src = $().attr('key', 'value');
      expect($src.length).toBe(0);
      expect($src[0]).toBeUndefined();
    });

    it('(map) : object map should set multiple attributes', () => {
      $('.apple').attr({
        id: 'apple',
        style: 'color:red;',
        'data-url': 'http://apple.com',
      });
      const attrs = $('.apple').attr();
      expect(attrs).toHaveProperty('id', 'apple');
      expect(attrs).toHaveProperty('style', 'color:red;');
      expect(attrs).toHaveProperty('data-url', 'http://apple.com');
    });

    it('(map, val) : should throw with wrong combination of arguments', () => {
      expect(() =>
        $('.apple').attr(
          {
            id: 'apple',
            style: 'color:red;',
            'data-url': 'http://apple.com',
          } as never,
          () => '',
        ),
      ).toThrow('Bad combination of arguments.');
    });

    it('(key, function) : should call the function and update the attribute with the return value', () => {
      const $fruits = $('#fruits');
      $fruits.attr('id', (index, value) => {
        expect(index).toBe(0);
        expect(value).toBe('fruits');
        return 'ninja';
      });
      const attrs = $fruits.attr();
      expect(attrs).toHaveProperty('id', 'ninja');
    });

    it('(key, function) : should ignore text nodes', () => {
      const $text = $(mixedText);
      $text.attr('class', () => 'ninja');
      const className = $text.attr('class');
      expect(className).toBe('ninja');
    });

    it('(key, value) : should correctly encode then decode unsafe values', () => {
      const $apple = $('.apple');
      $apple.attr(
        'href',
        'http://github.com/"><script>alert("XSS!")</script><br',
      );
      expect($apple.attr('href')).toBe(
        'http://github.com/"><script>alert("XSS!")</script><br',
      );

      $apple.attr(
        'href',
        'http://github.com/"><script>alert("XSS!")</script><br',
      );
      expect($apple.html()).not.toContain('<script>alert("XSS!")</script>');
    });

    it('(key, value) : should coerce values to a string', () => {
      const $apple = $('.apple');
      $apple.attr('data-test', 1 as never);
      expect($apple[0].attribs['data-test']).toBe('1');
      expect($apple.attr('data-test')).toBe('1');
    });

    it('(key, value) : handle removed boolean attributes', () => {
      const $apple = $('.apple');
      $apple.attr('autofocus', 'autofocus');
      expect($apple.attr('autofocus')).toBe('autofocus');
      $apple.removeAttr('autofocus');
      expect($apple.attr('autofocus')).toBeUndefined();
    });

    it('(key, value) : should remove non-boolean attributes with names or values similar to boolean ones', () => {
      const $apple = $('.apple');
      $apple.attr('data-autofocus', 'autofocus');
      expect($apple.attr('data-autofocus')).toBe('autofocus');
      $apple.removeAttr('data-autofocus');
      expect($apple.attr('data-autofocus')).toBeUndefined();
    });

    it('(key, value) : should remove attributes when called with null value', () => {
      const $pear = $('.pear').attr('autofocus', 'autofocus');
      expect($pear.attr('autofocus')).toBe('autofocus');
      $pear.attr('autofocus', null);
      expect($pear.attr('autofocus')).toBeUndefined();
    });

    it('(map) : should remove attributes with null values', () => {
      const $pear = $('.pear').attr({
        autofocus: 'autofocus',
        style: 'color:red',
      });
      expect($pear.attr('autofocus')).toBe('autofocus');
      expect($pear.attr('style')).toBe('color:red');
      $pear.attr({ autofocus: null, style: 'color:blue' });
      expect($pear.attr('autofocus')).toBeUndefined();
      expect($pear.attr('style')).toBe('color:blue');
    });

    it('(chaining) setting value and calling attr returns result', () => {
      const pearAttr = $('.pear').attr('foo', 'bar').attr('foo');
      expect(pearAttr).toBe('bar');
    });

    it('(chaining) setting attr to null returns a $', () => {
      const $pear = $('.pear').attr('foo', null);
      expect($pear).toBeInstanceOf($);
    });

    it('(chaining) setting attr to undefined returns a $', () => {
      const $pear = $('.pear').attr('foo', undefined);
      expect($('.pear')).toHaveLength(1);
      expect($('.pear').attr('foo')).toBeUndefined();
      expect($pear).toBeInstanceOf($);
    });

    it("(bool) shouldn't treat boolean attributes differently in XML mode", () => {
      const $xml = $.load('<input checked=checked disabled=yes />', {
        xml: true,
      })('input');

      expect($xml.attr('checked')).toBe('checked');
      expect($xml.attr('disabled')).toBe('yes');
    });
  });

  describe('.prop', () => {
    let $: CheerioAPI;
    let checkbox: Cheerio<Element>;

    beforeEach(() => {
      $ = load(inputs);
      checkbox = $('input[name=checkbox_on]');
    });

    it('(valid key) : valid prop should get value', () => {
      expect(checkbox.prop('checked')).toBe(true);
      checkbox.css('display', 'none');
      expect(checkbox.prop('style')).toHaveProperty('display', 'none');
      expect(checkbox.prop('style')).toHaveLength(1);
      expect(checkbox.prop('style')).toContain('display');
      expect(checkbox.prop('tagName')).toBe('INPUT');
      expect(checkbox.prop('nodeName')).toBe('INPUT');
    });

    it('(valid key) : should return on empty collection', () => {
      expect($(undefined).prop('checked')).toBeUndefined();
      expect($(undefined).prop('style')).toBeUndefined();
      expect($(undefined).prop('tagName')).toBeUndefined();
      expect($(undefined).prop('nodeName')).toBeUndefined();
    });

    it('should return undefined for the style of non-element nodes', () => {
      const $ = load('<div>text<!--comment--></div>');
      const contents = $('div').contents();

      expect(contents.eq(0).prop('style')).toBeUndefined();
      expect(contents.eq(1).prop('style')).toBeUndefined();
      expect($.root().prop('style')).toBeUndefined();
    });

    it('(invalid key) : invalid prop should get undefined', () => {
      expect(checkbox.prop('lol')).toBeUndefined();
      expect(checkbox.prop(4 as never)).toBeUndefined();
      expect(checkbox.prop(true as never)).toBeUndefined();
    });

    it('(key, value) : should set prop', () => {
      expect(checkbox.prop('checked')).toBe(true);
      checkbox.prop('checked', false);
      expect(checkbox.prop('checked')).toBe(false);
      checkbox.prop('checked', true);
      expect(checkbox.prop('checked')).toBe(true);
    });

    it('(key, value) : should update attribute', () => {
      expect(checkbox.prop('checked')).toBe(true);
      expect(checkbox.attr('checked')).toBe('checked');
      checkbox.prop('checked', false);
      expect(checkbox.prop('checked')).toBe(false);
      expect(checkbox.attr('checked')).toBeUndefined();
      checkbox.prop('checked', true);
      expect(checkbox.prop('checked')).toBe(true);
      expect(checkbox.attr('checked')).toBe('checked');
    });

    it('(key, value) : should update namespace', () => {
      const imgs = $('<img>\n\n<img>\n\n<img>');
      const nsHtml = 'http://www.w3.org/1999/xhtml';
      imgs.prop('src', '#').prop('namespace', nsHtml);
      expect(imgs.prop('namespace')).toBe(nsHtml);
      imgs.prop('attribs', null);
      expect(imgs.prop('src')).toBeUndefined();
      expect(imgs.prop('data-foo')).toBeUndefined();
    });

    /*
     * `name` and `type` are fields of domhandler's `Element` (the tag name and
     * the `ElementType` enum), so `prop` has to resolve them as the HTML
     * attributes of the same name, the way the DOM does.
     */
    it('(valid key) : should get the `name` and `type` attributes, not the DOM fields', () => {
      expect(checkbox.prop('name')).toBe('checkbox_on');
      expect(checkbox.prop('type')).toBe('checkbox');
      const button = $('#btn-valueless');
      expect(button.prop('name')).toBeUndefined();
      expect(button.prop('type')).toBeUndefined();
    });

    it('(key, value) : should set the `name` and `type` attributes', () => {
      const input = $('input[name=checkbox_on]').clone();
      input.prop('name', 'renamed').prop('type', 'radio');
      expect(input.prop('name')).toBe('renamed');
      expect(input.attr('name')).toBe('renamed');
      expect(input.prop('type')).toBe('radio');
      expect(input.attr('type')).toBe('radio');
      // The tag name must be untouched.
      expect(input.prop('tagName')).toBe('INPUT');
      expect(input.prop('outerHTML')).toBe(
        '<input type="radio" name="renamed" value="on" checked="">',
      );
    });

    it('(valid key) : should reflect className and htmlFor to their attributes', () => {
      const $doc = load(
        '<div class="apple"></div><label for="field">Name</label>' +
          '<output for="field"></output><span></span>',
      );
      expect($doc('div').prop('className')).toBe('apple');
      expect($doc('label').prop('htmlFor')).toBe('field');
      // Like the DOM, both default to the empty string when unset.
      expect($doc('span').prop('className')).toBe('');
      expect(load('<label></label>')('label').prop('htmlFor')).toBe('');
      // `htmlFor` only exists on <label> and <output> in browsers.
      expect($doc('span').prop('htmlFor')).toBeUndefined();

      $doc('div').prop('className', 'pear');
      $doc('label').prop('htmlFor', 'other');
      $doc('span').prop('htmlFor', 'other');
      expect($doc('div').attr('class')).toBe('pear');
      expect($doc('div').attr('className')).toBeUndefined();
      expect($doc('label').attr('for')).toBe('other');
      expect($doc('label').attr('htmlFor')).toBeUndefined();
      expect($doc('span').attr('for')).toBeUndefined();

      $doc('div').prop('className', (_i, old) => `${old} fruit`);
      expect($doc('div').prop('className')).toBe('pear fruit');
      $doc('div').prop({ className: 'durian' });
      expect($doc('div').attr('class')).toBe('durian');

      // Like the DOM, setting className to null stringifies it.
      $doc('div').prop('className', null);
      expect($doc('div').prop('className')).toBe('null');

      // Inherited Object names must not be treated as aliases.
      expect($doc('div').prop('toString')).not.toBe('');
      $doc('div').prop('constructor', 'x');
      expect($doc('div').attr('constructor')).toBeUndefined();
      expect($doc('div').prop('outerHTML')).not.toContain('[native code]');
    });

    it('(valid key) : should expose output htmlFor as a live token list', () => {
      const $doc = load('<output for="a b"></output><label for="a b"></label>');
      // <label>.htmlFor stays a plain string.
      expect($doc('label').prop('htmlFor')).toBe('a b');

      const list = $doc('output').prop('htmlFor');
      if (typeof list === 'string' || !list)
        throw new Error('expected token list');
      expect(list.length).toBe(2);
      expect(list.item(0)).toBe('a');
      expect(list.item(5)).toBeNull();
      expect(list[1]).toBe('b');
      expect(list.contains('a')).toBe(true);
      expect(list.contains('c')).toBe(false);
      /*
       * Unlike the mutating methods, contains() does not validate:
       * empty or whitespace-containing tokens simply return false,
       * matching DOMTokenList.contains in browsers.
       */
      expect(list.contains('')).toBe(false);
      expect(list.contains('a b')).toBe(false);
      expect(list.contains('a\tb')).toBe(false);
      // The mutating methods still reject such tokens.
      expect(() => list.add('')).toThrowError(
        expect.objectContaining({ name: 'SyntaxError' }),
      );
      expect(() => list.add('a b')).toThrowError(
        expect.objectContaining({ name: 'InvalidCharacterError' }),
      );
      expect([...list]).toEqual(['a', 'b']);
      expect(list.value).toBe('a b');
      expect(list.toString()).toBe('a b');

      // Mutations sync back to the attribute.
      list.add('c', 'a');
      expect($doc('output').attr('for')).toBe('a b c');
      list.remove('a');
      expect($doc('output').attr('for')).toBe('b c');
      expect(list.toggle('b')).toBe(false);
      expect($doc('output').attr('for')).toBe('c');
      expect(list.toggle('b', true)).toBe(true);
      expect($doc('output').attr('for')).toBe('c b');

      // Replace() with a new token keeps the old token's position.
      expect(list.replace('c', 'z')).toBe(true);
      expect($doc('output').attr('for')).toBe('z b');
      expect(list.replace('missing', 'z')).toBe(false);
      expect($doc('output').attr('for')).toBe('z b');

      /*
       * Replace() with an existing token keeps the earlier of the two
       * positions (DOMTokenList semantics, as in browsers).
       */
      $doc('output').attr('for', 'a x b');
      expect(list.replace('a', 'b')).toBe(true);
      expect($doc('output').attr('for')).toBe('b x');
      expect([...list]).toEqual(['b', 'x']);
      expect(list.value).toBe('b x');
      // Same when the existing token is the earlier one.
      $doc('output').attr('for', 'b x a');
      expect(list.replace('a', 'b')).toBe(true);
      expect($doc('output').attr('for')).toBe('b x');

      // Replacing a token with itself still normalises the attribute.
      $doc('output').attr('for', 'a  a b');
      expect(list.replace('a', 'a')).toBe(true);
      expect($doc('output').attr('for')).toBe('a b');

      // Iteration methods mirror DOMTokenList.
      $doc('output').attr('for', 'a b');
      const seen: [string, number][] = [];
      const thisArg = { tag: 'ctx' };
      list.forEach(function (this: typeof thisArg, value, key, l) {
        expect(this).toBe(thisArg);
        expect(l).toBe(list);
        seen.push([value, key]);
      }, thisArg);
      expect(seen).toEqual([
        ['a', 0],
        ['b', 1],
      ]);
      const entries: [number, string][] = [];
      for (const entry of list.entries()) entries.push(entry);
      expect(entries).toEqual([
        [0, 'a'],
        [1, 'b'],
      ]);
      const keys: number[] = [];
      for (const key of list.keys()) keys.push(key);
      expect(keys).toEqual([0, 1]);
      const values: string[] = [];
      for (const value of list.values()) values.push(value);
      expect(values).toEqual(['a', 'b']);

      // The iterator is live: mutations between steps are observed.
      $doc('output').attr('for', 'a b c');
      const iterator = list[Symbol.iterator]();
      expect(iterator.next()).toEqual({ value: 'a', done: false });
      list.remove('b');
      list.add('z');
      expect(iterator.next()).toEqual({ value: 'c', done: false });
      expect(iterator.next()).toEqual({ value: 'z', done: false });
      expect(iterator.next().done).toBe(true);

      /*
       * Direct attribute changes between steps are observed too (the
       * parsed-token cache invalidates when the raw value changes).
       */
      $doc('output').attr('for', 'a b c');
      const live = list[Symbol.iterator]();
      expect(live.next()).toEqual({ value: 'a', done: false });
      $doc('output').attr('for', 'a x');
      expect(live.next()).toEqual({ value: 'x', done: false });
      expect(live.next().done).toBe(true);
      expect([...list]).toEqual(['a', 'x']);

      // The setter callback receives the token list on <output>.
      $doc('output').attr('for', 'a b');
      $doc('output').prop('htmlFor', (_i, old) =>
        typeof old === 'string' || !old ? '' : [...old].join('-'),
      );
      expect($doc('output').attr('for')).toBe('a-b');

      // Attribute changes are reflected in the same live list.
      $doc('output').attr('for', 'x y');
      expect(list.length).toBe(2);
      expect(list.contains('x')).toBe(true);
      expect($doc('output').prop('htmlFor')).toBe(list);

      // Assigning a string forwards to the token list value.
      $doc('output').prop('htmlFor', 'p q');
      expect($doc('output').attr('for')).toBe('p q');
      list.value = 'r';
      expect($doc('output').attr('for')).toBe('r');

      // Empty output still gets a (empty) token list.
      const empty = load('<output></output>')('output').prop('htmlFor');
      if (typeof empty === 'string' || !empty)
        throw new Error('expected token list');
      expect(empty.length).toBe(0);
      empty.add('field');
      expect(empty.value).toBe('field');
    });

    it('(valid key) : token list indexed properties and serialisation', () => {
      const $doc = load('<output for="a b"></output>');
      const list = $doc('output').prop('htmlFor');
      if (typeof list === 'string' || !list)
        throw new Error('expected token list');

      // Indexed properties participate in lookup and enumeration.
      expect(0 in list).toBe(true);
      expect(2 in list).toBe(false);
      expect(Object.keys(list)).toEqual(['0', '1']);
      expect(Array.prototype.slice.call(list)).toEqual(['a', 'b']);
      expect({ ...list }).toEqual({ 0: 'a', 1: 'b' });
      expect(Object.getOwnPropertyDescriptor(list, '0')).toEqual({
        value: 'a',
        writable: false,
        enumerable: true,
        configurable: true,
      });

      /*
       * `toJSON` returns the attribute value, so serialising does not
       * reach the element internals (which form a cycle).
       */
      expect(list.toJSON()).toBe('a b');
      expect(JSON.stringify(list)).toBe('"a b"');
      expect(JSON.stringify({ ids: list })).toBe('{"ids":"a b"}');
      expect('01' in list).toBe(false);
      expect(Object.getOwnPropertyDescriptor(list, '2')).toBeUndefined();
    });

    it('(valid key) : token list keeps an absent for attribute absent', () => {
      const $doc = load('<output></output>');
      const list = $doc('output').prop('htmlFor');
      if (typeof list === 'string' || !list)
        throw new Error('expected token list');

      list.remove('missing');
      expect($doc('output').attr('for')).toBeUndefined();
      list.remove();
      list.add();
      expect(list.toggle('missing', false)).toBe(false);
      expect($doc('output').attr('for')).toBeUndefined();
      expect($doc('output').prop('outerHTML')).not.toContain('for=');

      // Once present, emptying the set keeps the (empty) attribute.
      list.add('field');
      list.remove('field');
      expect($doc('output').attr('for')).toBe('');
    });

    it('(valid key) : should reflect case-preserved class and for attributes', () => {
      const $doc = load(
        '<div CLASS="apple"></div><label FOR="field">Name</label>' +
          '<output FOR="a b"></output><span></span>',
        {
          xml: {
            xmlMode: false,
            lowerCaseAttributeNames: false,
          },
        },
      );

      expect($doc('div').prop('className')).toBe('apple');
      expect($doc('label').prop('htmlFor')).toBe('field');

      $doc('div').prop('className', 'pear');
      $doc('label').prop('htmlFor', 'other');
      expect($doc('div').attr('CLASS')).toBe('pear');
      expect($doc('div').attr('class')).toBeUndefined();
      expect($doc('label').attr('FOR')).toBe('other');
      expect($doc('label').attr('for')).toBeUndefined();

      const list = $doc('output').prop('htmlFor');
      if (typeof list === 'string' || !list)
        throw new Error('expected token list');
      expect(list.value).toBe('a b');
      list.add('c');
      expect($doc('output').attr('FOR')).toBe('a b c');
      expect($doc('output').attr('for')).toBeUndefined();

      $doc('output').prop('htmlFor', 'p q');
      expect($doc('output').attr('FOR')).toBe('p q');
      expect($doc('output').attr('for')).toBeUndefined();

      // Attributes that do not exist yet use the canonical lowercase name.
      $doc('span').prop('className', 'new');
      expect($doc('span').attr('class')).toBe('new');
      const $label = load('<label></label>', {
        xml: {
          xmlMode: false,
          lowerCaseAttributeNames: false,
        },
      });
      $label('label').prop('htmlFor', 'field');
      expect($label('label').attr('for')).toBe('field');
    });

    it('(valid key) : should reflect htmlFor for uppercase tag names', () => {
      const $doc = load(
        '<OUTPUT FOR="a b"></OUTPUT><LABEL FOR="field">Name</LABEL>',
        {
          xml: {
            xmlMode: false,
            lowerCaseTags: false,
            lowerCaseAttributeNames: false,
          },
        },
      );
      const $output = $doc('*').eq(0);
      const $label = $doc('*').eq(1);
      expect($label.prop('htmlFor')).toBe('field');

      const list = $output.prop('htmlFor');
      if (typeof list === 'string' || !list)
        throw new Error('expected token list');
      expect([...list]).toEqual(['a', 'b']);
      list.add('c');
      expect($output.attr('FOR')).toBe('a b c');
      expect($output.attr('for')).toBeUndefined();

      $label.prop('htmlFor', 'other');
      expect($label.attr('FOR')).toBe('other');
      $output.prop('htmlFor', 'p q');
      expect($output.attr('FOR')).toBe('p q');

      // XML mode stays case-sensitive.
      const $xml = load('<OUTPUT FOR="a b"></OUTPUT>', { xml: true });
      expect($xml('*').eq(0).prop('htmlFor')).toBeUndefined();
    });

    it('(valid key) : catch-all prop typing should include the token list', () => {
      const $doc = load('<output for="a b"></output>');
      const name = 'htmlFor' as string;
      expectTypeOf($doc('output').prop(name)).toEqualTypeOf<
        string | TokenListProp
      >();
      expectTypeOf($doc('output').prop('htmlFor')).toEqualTypeOf<
        string | TokenListProp | undefined
      >();
      const list = $doc('output').prop(name);
      if (typeof list === 'string' || !list)
        throw new Error('expected token list');
      expect([...list]).toEqual(['a', 'b']);

      $doc('output').prop(name, (_i, old) =>
        typeof old === 'string' || !old ? '' : [...old].join('-'),
      );
      expect($doc('output').attr('for')).toBe('a-b');
    });

    it('(valid key) : should not reflect className and htmlFor in XML mode', () => {
      const $xml = load('<label for="field" class="apple" />', {
        xml: true,
      });
      expect($xml('label').prop('className')).toBeUndefined();
      expect($xml('label').prop('htmlFor')).toBeUndefined();

      $xml('label').prop('className', 'pear');
      $xml('label').prop('htmlFor', 'other');
      expect($xml('label').attr('class')).toBe('apple');
      expect($xml('label').attr('for')).toBe('field');
    });

    it('(valid key) : should not reflect htmlFor on foreign-content elements', () => {
      const $doc = load(
        '<svg><output for="a b"></output><label for="field"></label></svg>',
      );
      /*
       * SVG <output>/<label> have no HTMLOutputElement/HTMLLabelElement
       * htmlFor, so they stay on the regular property path.
       */
      expect($doc('output').prop('htmlFor')).toBeUndefined();
      expect($doc('label').prop('htmlFor')).toBeUndefined();
      $doc('output').prop('htmlFor', 'x');
      $doc('label').prop('htmlFor', 'x');
      expect($doc('output').attr('for')).toBe('a b');
      expect($doc('label').attr('for')).toBe('field');
    });

    it('(valid key) : should not reflect className on SVG elements', () => {
      const $doc = load('<svg><g class="x"></g></svg><div class="y"></div>');
      /*
       * SVGElement.className is an SVGAnimatedString, not the HTML
       * string property, so SVG elements stay on the regular path
       * while HTML elements in the same document still reflect.
       */
      expect($doc('g').prop('className')).toBeUndefined();
      $doc('g').prop('className', 'z');
      expect($doc('g').attr('class')).toBe('x');
      expect($doc('div').prop('className')).toBe('y');
      $doc('div').prop('className', 'w');
      expect($doc('div').attr('class')).toBe('w');
    });

    it('(valid key) : should reflect className on MathML elements', () => {
      const $doc = load('<math class="x"><mi class="y">a</mi></math>');
      /*
       * Unlike SVG, MathML elements inherit the string `className`
       * property, so it reflects the `class` attribute.
       */
      expect($doc('math').prop('className')).toBe('x');
      expect($doc('mi').prop('className')).toBe('y');
      $doc('math').prop('className', 'z');
      expect($doc('math').attr('class')).toBe('z');
      expect($doc('math').attr('className')).toBeUndefined();
    });

    it('(valid key) : should not reflect on unnamespaced foreign content', () => {
      /*
       * Htmlparser2 (cheerio/slim) leaves `namespace` unset even for
       * SVG descendants, so foreign content is recognised from the
       * element's ancestry instead.
       */
      const $doc = loadSlim(
        '<svg><g class="x"></g><output for="a b"></output>' +
          '<label for="field"></label>' +
          '<foreignObject><div class="y"><output for="c"></output></div>' +
          '</foreignObject></svg>' +
          '<math class="m"><mi class="n"></mi></math>',
      );
      expect($doc('g').prop('className')).toBeUndefined();
      $doc('g').prop('className', 'z');
      expect($doc('g').attr('class')).toBe('x');
      expect($doc('svg > output').prop('htmlFor')).toBeUndefined();
      expect($doc('svg > label').prop('htmlFor')).toBeUndefined();
      // HTML inside an integration point reflects again.
      expect($doc('div').prop('className')).toBe('y');
      expect($doc('div output').prop('htmlFor')).toMatchObject({
        value: 'c',
      });
      // MathML className is a string, namespaced or not.
      expect($doc('math').prop('className')).toBe('m');
      expect($doc('mi').prop('className')).toBe('n');
    });

    it('(valid key) : should reflect on breakout elements in unnamespaced foreign content', () => {
      /*
       * Breakout elements (`div`, `p`, `span`, ...) leave foreign content
       * in the HTML parser, so parse5 gives them the HTML namespace.
       * Htmlparser2 keeps them nested under <svg>/<math>; reflection must
       * still match the namespaced result.
       */
      const $doc = loadSlim(
        '<svg><div class="y"></div><p class="z"></p>' +
          '<span><label for="field"></label></span><g class="x"></g></svg>' +
          '<math><div><label for="other"></label></div></math>',
      );
      expect($doc('div').eq(0).prop('className')).toBe('y');
      expect($doc('p').prop('className')).toBe('z');
      expect($doc('span label').prop('htmlFor')).toBe('field');
      expect($doc('math label').prop('htmlFor')).toBe('other');
      // Non-breakout SVG content still does not reflect.
      expect($doc('g').prop('className')).toBeUndefined();
      // `mglyph` is not a MathML text integration point.
      const $math = loadSlim(
        '<math><mglyph><label for="field"></label></mglyph></math>',
      );
      expect($math('label').prop('htmlFor')).toBeUndefined();
    });

    it('(valid key) : batch className writes on nested elements stay linear', () => {
      /*
       * Unnamespaced (slim) elements infer their kind from ancestry.
       * A batch write over nested elements must share that ancestor
       * work: rescanning every ancestor per element is quadratic in
       * the nesting depth.
       */
      const length = 1000;
      const $doc = loadSlim(
        `${'<div>'.repeat(length)}${'</div>'.repeat(length)}`,
      );
      let reads = 0;
      for (const div of $doc('div').toArray()) {
        let { parent } = div;
        Object.defineProperty(div, 'parent', {
          get() {
            reads++;
            return parent;
          },
          set(value: typeof parent) {
            parent = value;
          },
        });
      }

      $doc('div').prop('className', 'x');

      expect($doc('div.x')).toHaveLength(length);
      expect(reads).toBeLessThan(10 * length);
    });

    it('(valid key) : integration points only apply in their own namespace', () => {
      /*
       * In unnamespaced (htmlparser2/slim) trees, a MathML text
       * integration point name inside SVG (and vice versa) is just a
       * foreign element, so its descendants stay foreign.
       */
      const foreign = [
        '<svg><mi><output for="a"></output></mi></svg>',
        '<svg><annotation-xml encoding="text/html">' +
          '<output for="a"></output></annotation-xml></svg>',
        '<math><title><output for="a"></output></title></math>',
        '<math><foreignObject><output for="a"></output></foreignObject></math>',
        // Nested foreign content inside an integration point is tracked.
        '<svg><foreignObject><math><title>' +
          '<output for="a"></output></title></math></foreignObject></svg>',
        '<math><mi><svg><mi><output for="a"></output></mi></svg></mi></math>',
      ];
      for (const markup of foreign) {
        expect(loadSlim(markup)('output').prop('htmlFor')).toBeUndefined();
      }

      const html = [
        '<math><mi><output for="a"></output></mi></math>',
        '<svg><title><output for="a"></output></title></svg>',
        '<svg><foreignObject><math><mi>' +
          '<output for="a"></output></mi></math></foreignObject></svg>',
      ];
      for (const markup of html) {
        expect(loadSlim(markup)('output').prop('htmlFor')).toMatchObject({
          value: 'a',
        });
      }
    });

    it('(valid key) : annotation-xml encoding name is case-insensitive', () => {
      const $doc = loadSlim(
        '<math><annotation-xml ENCODING="text/html">' +
          '<output for="a b"></output></annotation-xml></math>',
        { xml: { xmlMode: false, lowerCaseAttributeNames: false } },
      );
      expect($doc('output').prop('htmlFor')).toMatchObject({ value: 'a b' });
    });

    it('(valid key) : foreign content with missing attribs does not throw', () => {
      const $font = loadSlim(
        '<svg><font><output for="a"></output></font></svg>',
      );
      const font = $font('font')[0];
      // Hand-built slim trees may omit attribs entirely.
      delete (font as { attribs?: unknown }).attribs;
      expect($font('output').prop('htmlFor')).toBeUndefined();

      const $annotation = loadSlim(
        '<math><annotation-xml><output for="a"></output>' +
          '</annotation-xml></math>',
      );
      const annotation = $annotation('annotation-xml')[0];
      (annotation as { attribs: unknown }).attribs = null;
      expect($annotation('output').prop('htmlFor')).toBeUndefined();
    });

    it('(valid key) : contains converts its token before reading tokens', () => {
      const $doc = load('<output for="a"></output>');
      const list = $doc('output').prop('htmlFor');
      if (typeof list === 'string' || !list)
        throw new Error('expected token list');
      /*
       * DOMString conversion runs user code; if it mutates the
       * attribute, contains() must observe the mutated tokens.
       */
      const token = {
        toString() {
          $doc('output').attr('for', 'b');
          return 'b';
        },
      };
      expect(
        (list as unknown as { contains(t: unknown): boolean }).contains(token),
      ).toBe(true);
    });

    it('(valid key) : token list converts arguments like DOMTokenList', () => {
      const $doc = load('<output for="a b"></output>');
      const list = $doc('output').prop('htmlFor');
      if (typeof list === 'string' || !list)
        throw new Error('expected token list');
      // WebIDL unsigned long conversion for item().
      expect(list.item(1.9)).toBe('b');
      expect(list.item(Number.NaN)).toBe('a');
      expect(list.item(-1)).toBeNull();
      // DOMString conversion for tokens, as JS callers may pass non-strings.
      const loose = list as unknown as {
        add(token: unknown): void;
        contains(token: unknown): boolean;
        remove(token: unknown): void;
      };
      loose.add(123);
      expect($doc('output').attr('for')).toBe('a b 123');
      expect(list.item(2)).toBe('123');
      expect(loose.contains(123)).toBe(true);
      expect(list.contains('123')).toBe(true);
      loose.remove(123);
      expect($doc('output').attr('for')).toBe('a b');
      expect(Object.prototype.toString.call(list)).toBe(
        '[object DOMTokenList]',
      );
    });

    it('(valid key) : string callbacks keep compiling for literal names', () => {
      const $doc = load('<a title="hi"></a>');
      $doc('a').prop('title', (_i, old) => old.toUpperCase());
      expect($doc('a').attr('title')).toBe('HI');
    });

    it('(valid key) : token list rejects index writes and defineProperty', () => {
      const $doc = load('<output for="a"></output>');
      const list = $doc('output').prop('htmlFor');
      if (typeof list === 'string' || !list)
        throw new Error('expected token list');

      expect(() => {
        (list as unknown as Record<string, unknown>)['0'] = 'x';
      }).toThrowError(TypeError);
      expect(() => Object.defineProperty(list, 'x', { value: 1 })).toThrowError(
        TypeError,
      );
      expect(() =>
        Object.defineProperty(list, '0', { value: 'x' }),
      ).toThrowError(TypeError);

      list.remove('a');
      expect(list.length).toBe(0);
      expect(list[0]).toBeUndefined();
      expect(0 in list).toBe(false);
      expect(Object.keys(list)).toEqual([]);
      expect({ ...list }).toEqual({});

      // Writing `value` still works.
      list.value = 'b c';
      expect($doc('output').attr('for')).toBe('b c');
      expect([...list]).toEqual(['b', 'c']);
    });

    it('(valid key) : token list refuses extension prevention like jsdom', () => {
      const $doc = load('<output for="a b"></output>');
      const list = $doc('output').prop('htmlFor');
      if (typeof list === 'string' || !list)
        throw new Error('expected token list');

      expect(() => Object.preventExtensions(list)).toThrowError(TypeError);
      expect(() => Object.freeze(list)).toThrowError(TypeError);
      expect(() => Object.seal(list)).toThrowError(TypeError);
      // The target stayed extensible, so enumeration keeps working.
      expect(Object.isExtensible(list)).toBe(true);
      expect(Object.keys(list)).toEqual(['0', '1']);
      expect({ ...list }).toEqual({ 0: 'a', 1: 'b' });
      list.add('c');
      expect(Object.keys(list)).toEqual(['0', '1', '2']);
    });

    it('(valid key) : single-type-argument prop overloads compile', () => {
      const $doc = load('<div customname="v"></div>');
      expect($doc('div').prop<Element>('customname')).toBe('v');
      $doc('div').prop<Element>('customname', 'w');
      expect($doc('div').prop<Element>('customname')).toBe('w');
      $doc('div').prop<Element>('customname', (_i, old) =>
        typeof old === 'string' ? `${old}!` : 'x',
      );
      expect($doc('div').attr('customname')).toBe('w!');
    });

    it('(valid key) : literal prop names keep their string type', () => {
      const $doc = load('<a href="/x"></a><output for="a"></output>');
      expectTypeOf($doc('a').prop('href')).toEqualTypeOf<string | undefined>();
      expectTypeOf($doc('a').prop('title')).toEqualTypeOf<string>();
      expect($doc('a').prop('href')).toBe('/x');
    });

    it('(key, value) : should not set the read-only tagName and nodeName aliases', () => {
      checkbox.prop('tagName', 'script');
      checkbox.prop('nodeName', 'script');
      expect(checkbox.prop('tagName')).toBe('INPUT');
      expect(checkbox.attr('nodeName')).toBeUndefined();
    });

    it('(key, value) : should ignore empty collection', () => {
      expect($(undefined).prop('checked')).toBeUndefined();
      $(undefined).prop('checked', true);
      expect($(undefined).prop('checked')).toBeUndefined();
    });

    it('(map) : object map should set multiple props', () => {
      checkbox.prop({
        id: 'check',
        checked: false,
      });
      expect(checkbox.prop('id')).toBe('check');
      expect(checkbox.prop('checked')).toBe(false);
    });

    it('(map, val) : should throw with wrong combination of arguments', () => {
      expect(() =>
        $('.apple').prop(
          {
            id: 'check',
            checked: false,
          } as never,
          () => '',
        ),
      ).toThrow('Bad combination of arguments.');
    });

    it('(key, function) : should call the function and update the prop with the return value', () => {
      checkbox.prop('checked', (index, value) => {
        expect(index).toBe(0);
        expect(value).toBe(true);
        return false;
      });
      expect(checkbox.prop('checked')).toBe(false);
    });

    it('(key, value) : should support chaining after setting props', () => {
      expect(checkbox.prop('checked', false)).toBe(checkbox);
    });

    it('(invalid element/tag) : prop should return undefined', () => {
      expect($(undefined).prop('prop')).toBeUndefined();
      expect($(null as never).prop('prop')).toBeUndefined();
    });

    it('("href") : should resolve links with `baseURI`', () => {
      const $ = load(
        `
          <a id="1" href="http://example.org">example1</a>
          <a id="2" href="//example.org">example2</a>
          <a id="3" href="/example.org">example3</a>
          <a id="4" href="example.org">example4</a>
        `,
        { baseURI: 'http://example.com/page/1' },
      );

      expect($('#1').prop('href')).toBe('http://example.org/');
      expect($('#2').prop('href')).toBe('http://example.org/');
      expect($('#3').prop('href')).toBe('http://example.com/example.org');
      expect($('#4').prop('href')).toBe('http://example.com/page/example.org');

      expect($(undefined).prop('href')).toBeUndefined();
    });

    it('("href") : should skip values without an href', () => {
      const $ = load('<a id="1">example1</a>');
      expect($('#1').prop('href')).toBeUndefined();
    });

    it('("src") : should resolve links with `baseURI`', () => {
      const $ = load(
        `
          <img id="1" src="http://example.org/image.png">
          <iframe id="2" src="//example.org/page.html"></iframe>
          <audio id="3" src="/example.org/song.mp3"></audio>
          <source id="4" src="example.org/image.png">
        `,
        { baseURI: 'http://example.com/page/1' },
      );

      expect($('#1').prop('src')).toBe('http://example.org/image.png');
      expect($('#2').prop('src')).toBe('http://example.org/page.html');
      expect($('#3').prop('src')).toBe(
        'http://example.com/example.org/song.mp3',
      );
      expect($('#4').prop('src')).toBe(
        'http://example.com/page/example.org/image.png',
      );

      expect($(undefined).prop('src')).toBeUndefined();
    });

    it('("outerHTML") : should render properly', () => {
      const outerHtml = '<div><a></a></div>';
      const $a = $(outerHtml);

      expect($a.prop('outerHTML')).toBe(outerHtml);

      expect($(undefined).prop('outerHTML')).toBeUndefined();
    });

    it('("outerHTML") : should support root nodes', () => {
      const $ = load('<div></div>');
      expect($.root().prop('outerHTML')).toBe(
        '<html><head></head><body><div></div></body></html>',
      );
    });

    it('("innerHTML") : should render properly', () => {
      const $a = $('<div><a></a></div>');

      expect($a.prop('innerHTML')).toBe('<a></a>');

      expect($(undefined).prop('innerHTML')).toBeUndefined();
    });

    it('("textContent") : should render properly', () => {
      expect($('select').children().prop('textContent')).toBe(
        'Option not selected',
      );

      expect($(script).prop('textContent')).toBe('A  var foo = "bar";B');

      expect($(undefined).prop('textContent')).toBeUndefined();
    });

    it('("textContent") : should include style and script tags', () => {
      const $ = load(
        '<body>Welcome <div>Hello, testing text function,<script>console.log("hello")</script></div><style type="text/css">.cf-hidden { display: none; }</style>End of message</body>',
      );
      expect($('body').prop('textContent')).toBe(
        'Welcome Hello, testing text function,console.log("hello").cf-hidden { display: none; }End of message',
      );
      expect($('style').prop('textContent')).toBe(
        '.cf-hidden { display: none; }',
      );
      expect($('script').prop('textContent')).toBe('console.log("hello")');
    });

    it('("innerText") : should render properly', () => {
      expect($('select').children().prop('innerText')).toBe(
        'Option not selected',
      );

      expect($(script).prop('innerText')).toBe('AB');

      expect($(undefined).prop('innerText')).toBeUndefined();
    });

    it('("innerText") : should omit style and script tags', () => {
      const $ = load(
        '<body>Welcome <div>Hello, testing text function,<script>console.log("hello")</script></div><style type="text/css">.cf-hidden { display: none; }</style>End of message</body>',
      );
      expect($('body').prop('innerText')).toBe(
        'Welcome Hello, testing text function,End of message',
      );
      expect($('style').prop('innerText')).toBe('');
      expect($('script').prop('innerText')).toBe('');
    });

    it('(inherited properties) : prop should support inherited properties', () => {
      expect($('select').prop('childNodes')).toBe($('select')[0].childNodes);
    });

    it('(key) : should skip text nodes', () => {
      const $text = load(mixedText);
      const $body = $text($text('body')[0].children);

      expect($text($body[1]).prop('tagName')).toBeUndefined();

      $body.prop('test-name', () => 'tester');
      expect($text('body').html()).toBe(
        '<a test-name="tester">1</a>TEXT<b test-name="tester">2</b>',
      );
    });

    it("(bool) shouldn't treat boolean attributes differently in XML mode", () => {
      const $xml = $.load('<input checked=checked disabled=yes />', {
        xml: true,
      })('input');

      expect($xml.prop('checked')).toBe('checked');
      expect($xml.prop('disabled')).toBe('yes');
    });
  });

  describe('.data', () => {
    let $: CheerioAPI;

    beforeEach(() => {
      $ = load(chocolates);
    });

    it('() : should get all data attributes initially declared in the markup', () => {
      const data = $('.linth').data();
      expect(data).toStrictEqual({
        highlight: 'Lindor',
        origin: 'swiss',
      });
    });

    it('() : should get all data set via `data`', () => {
      const $el = cheerio('<div>');
      $el.data('a', 1);
      $el.data('b', 2);

      expect($el.data()).toStrictEqual({
        a: 1,
        b: 2,
      });
    });

    it('() : should get all data attributes initially declared in the markup merged with all data additionally set via `data`', () => {
      const $el = cheerio('<div data-a="a" data-b="b">');
      $el.data('b', 'b-modified');
      $el.data('c', 'c');

      expect($el.data()).toStrictEqual({
        a: 'a',
        b: 'b-modified',
        c: 'c',
      });
    });

    it('() : no data attribute should return an empty object', () => {
      const data = $('.cailler').data();
      expect(Object.keys(data)).toHaveLength(0);
      expect($('.free').data()).toBeUndefined();
    });

    it('(invalid key) : invalid data attribute should return `undefined`', () => {
      const data = $('.frey').data('lol');
      expect(data).toBeUndefined();
    });

    it('(valid key) : valid data attribute should get value', () => {
      const highlight = $('.linth').data('highlight');
      const origin = $('.linth').data('origin');

      expect(highlight).toBe('Lindor');
      expect(origin).toBe('swiss');
    });

    it('(key) : should translate camel-cased key values to hyphen-separated versions', () => {
      const $el = cheerio(
        '<div data--three-word-attribute="a" data-foo-Bar_BAZ-="b">',
      );

      expect($el.data('ThreeWordAttribute')).toBe('a');
      expect($el.data('fooBar_baz-')).toBe('b');
    });

    it('(key) : should retrieve object values', () => {
      const data = {};
      const $el = cheerio('<div>');

      $el.data('test', data);

      expect($el.data('test')).toBe(data);
    });

    it('(key) : should parse JSON data derived from the markup', () => {
      const $el = cheerio('<div data-json="[1, 2, 3]">');

      expect($el.data('json')).toStrictEqual([1, 2, 3]);
    });

    it('(key) : should not parse JSON data set via the `data` API', () => {
      const $el = cheerio('<div>');
      $el.data('json', '[1, 2, 3]');

      expect($el.data('json')).toBe('[1, 2, 3]');
    });

    // See https://api.jquery.com/data/ and https://bugs.jquery.com/ticket/14523
    it('(key) : should ignore the markup value after the first access', () => {
      const $el = cheerio('<div data-test="a">');

      expect($el.data('test')).toBe('a');

      $el.attr('data-test', 'b');

      expect($el.data('test')).toBe('a');
    });

    it('(key) : should recover from malformed JSON', () => {
      const $el = cheerio('<div data-custom="{{templatevar}}">');

      expect($el.data('custom')).toBe('{{templatevar}}');
    });

    it('("") : should accept the empty string as a name', () => {
      const $el = cheerio('<div data-="a">');

      expect($el.data('')).toBe('a');
    });

    it('(hyphen key) : data addribute with hyphen should be camelized ;-)', () => {
      const data = $('.frey').data();
      expect(data).toStrictEqual({
        taste: 'sweet',
        bestCollection: 'Mahony',
      });
    });

    it('(key, value) : should set data attribute', () => {
      // Adding as object.
      const a = $('.frey').data({
        balls: 'giandor',
      });
      // Adding as string.
      const b = $('.linth').data('snack', 'chocoletti');

      expect(() => {
        a.data(4 as never, 'throw');
      }).not.toThrow();
      expect(a.data('balls')).toStrictEqual('giandor');
      expect(b.data('snack')).toStrictEqual('chocoletti');
    });

    it('(key, value) : should set data for all elements in the selection', () => {
      $('li').data('foo', 'bar');

      expect($('li').eq(0).data('foo')).toStrictEqual('bar');
      expect($('li').eq(1).data('foo')).toStrictEqual('bar');
      expect($('li').eq(2).data('foo')).toStrictEqual('bar');
    });

    it('should set data when the selection starts with a text node', () => {
      const $ = load('<div>text<span></span></div>');
      const contents = $('div').contents();

      expect(contents.data('foo', 'bar')).toBe(contents);
      expect($('span').data('foo')).toBe('bar');
      expect(contents.data({ baz: 'qux' })).toBe(contents);
      expect($('span').data('baz')).toBe('qux');
    });

    it('(map) : object map should set multiple data attributes', () => {
      const { data } = $('.linth').data({
        id: 'Cailler',
        flop: 'Pippilotti Rist',
        top: 'Frigor',
        url: 'http://www.cailler.ch/',
      })[0] as never;

      expect(data).toHaveProperty('id', 'Cailler');
      expect(data).toHaveProperty('flop', 'Pippilotti Rist');
      expect(data).toHaveProperty('top', 'Frigor');
      expect(data).toHaveProperty('url', 'http://www.cailler.ch/');
    });

    describe('(attr) : data-* attribute type coercion :', () => {
      it('boolean', () => {
        const $el = cheerio('<div data-bool="true">');
        expect($el.data('bool')).toBe(true);
      });

      it('number', () => {
        const $el = cheerio('<div data-number="23">');
        expect($el.data('number')).toBe(23);
      });

      it('number (scientific notation is not coerced)', () => {
        const $el = cheerio('<div data-sci="1E10">');
        expect($el.data('sci')).toBe('1E10');
      });

      it('null', () => {
        const $el = cheerio('<div data-null="null">');
        expect($el.data('null')).toBe(null);
      });

      it('object', () => {
        const $el = cheerio('<div data-obj=\'{ "a": 45 }\'>');
        expect($el.data('obj')).toStrictEqual({ a: 45 });
      });

      it('array', () => {
        const $el = cheerio('<div data-array="[1, 2, 3]">');
        expect($el.data('array')).toStrictEqual([1, 2, 3]);
      });
    });

    it('(key, value) : should skip text nodes', () => {
      const $text = load(mixedText);
      const $body = $text($text('body')[0].children);

      $body.data('snack', 'chocoletti');

      expect($text('b').data('snack')).toBe('chocoletti');
    });
  });

  describe('.val', () => {
    let $: CheerioAPI;

    beforeEach(() => {
      $ = load(inputs);
    });

    it('(): on div should get undefined', () => {
      expect($('<div>').val()).toBeUndefined();
    });

    it('(): on button should get value', () => {
      const val = $('#btn-value').val();
      expect(val).toBe('button');
    });
    it('(): on button with no value should get undefined', () => {
      const val = $('#btn-valueless').val();
      expect(val).toBeUndefined();
    });
    it('(): on select should get value', () => {
      const val = $('select#one').val();
      expect(val).toBe('option_selected');
    });
    it('(): on select with no value should get text', () => {
      const val = $('select#one-valueless').val();
      expect(val).toBe('Option selected');
    });
    it('(): on select with no value should get converted HTML', () => {
      const val = $('select#one-html-entity').val();
      expect(val).toBe('Option <selected>');
    });
    it('(): on select with no value should get text content', () => {
      const val = $('select#one-nested').val();
      expect(val).toBe('Option selected');
    });
    it('(): on option should get value', () => {
      const val = $('select#one option').eq(0).val();
      expect(val).toBe('option_not_selected');
    });
    it('(): on text input should get value', () => {
      const val = $('input[type="text"]').val();
      expect(val).toBe('input_text');
    });

    it('(): on textarea should read only the first matched control', () => {
      const $textareas = load(
        '<textarea>first</textarea><textarea>second</textarea>',
      )('textarea');

      expect($textareas.val()).toBe('first');
    });

    it('(): on multiple select should read only the first matched control', () => {
      const $selects = load(
        '<select multiple><option value="first" selected>first</option></select>' +
          '<select multiple><option value="second" selected>second</option></select>',
      )('select');

      expect($selects.val()).toStrictEqual(['first']);
    });

    it('(): on checked checkbox should get value', () => {
      const val = $('input[name="checkbox_on"]').val();
      expect(val).toBe('on');
    });
    it('(): on unchecked checkbox should get value', () => {
      const val = $('input[name="checkbox_off"]').val();
      expect(val).toBe('off');
    });
    it('(): on valueless checkbox should get value', () => {
      const val = $('input[name="checkbox_valueless"]').val();
      expect(val).toBe('on');
    });
    it('(): on radio should get value', () => {
      const val = $('input[type="radio"]').val();
      expect(val).toBe('off');
    });
    it('(): on valueless radio should get value', () => {
      const val = $('input[name="radio_valueless"]').val();
      expect(val).toBe('on');
    });
    it('(): on multiple select should get an array of values', () => {
      const val = $('select#multi').val();
      expect(val).toStrictEqual(['2', '3']);
    });
    it('(): on multiple select with no value attribute should get an array of text content', () => {
      const val = $('select#multi-valueless').val();
      expect(val).toStrictEqual(['2', '3']);
    });
    it('(): on multiple select should return option values, falling back to text', () => {
      const $select = load(
        '<select multiple><option value="a" selected>Alpha</option><option selected>Label</option></select>',
      )('select');
      expect($select.val()).toStrictEqual(['a', 'Label']);
    });
    it('(): with no selector matches should return nothing', () => {
      const val = $('.nasty').val();
      expect(val).toBeUndefined();
    });
    it('(invalid value): should only handle arrays when it has the attribute multiple', () => {
      const val = $('select#one').val([]);
      expect(val).not.toBeUndefined();
    });
    it('(value): on empty set should get `this`', () => {
      const $empty = $([]);
      expect($empty.val('test')).toBe($empty);
    });
    it('(value): on input text should set value', () => {
      const element = $('input[type="text"]').val('test');
      expect(element.val()).toBe('test');
    });
    it('(value): on select should set value', () => {
      const element = $('select#one').val('option_not_selected');
      expect(element.val()).toBe('option_not_selected');
    });
    it('(value): on option should set value', () => {
      const element = $('select#one option').eq(0).val('option_changed');
      expect(element.val()).toBe('option_changed');
    });
    it('(value): on select should select option with a double quote in its value', () => {
      const $select = load(
        '<select><option value="a">a</option><option value="a&quot;b">quote</option></select>',
      )('select');
      expect(() => $select.val('a"b')).not.toThrow();
      expect($select.val()).toBe('a"b');
    });
    it('(value): on select should select option with a backslash in its value', () => {
      const $select = load(
        String.raw`<select><option value="a">a</option><option value="a\b">backslash</option></select>`,
      )('select');
      $select.val(String.raw`a\b`);
      expect($select.val()).toBe(String.raw`a\b`);
    });
    it('(value): on select should select a valueless option by its text', () => {
      const $select = load(
        '<select><option>first</option><option>second</option></select>',
      )('select');
      $select.val('second');
      expect($select.val()).toBe('second');
    });
    it('(value): on radio should set value', () => {
      const element = $('input[name="radio"]').val('off');
      expect(element.val()).toBe('off');
    });
    it('(value): on radio with special characters should set value', () => {
      const element = $('input[name="radio[brackets]"]').val('off');
      expect(element.val()).toBe('off');
    });
    it('(values): on multiple select should set multiple values', () => {
      const element = $('select#multi').val(['1', '3', '4']);
      expect(element.val()).toHaveLength(3);
    });
    it('(value): on select should match numbers against option values', () => {
      const $select = load(
        '<select><option value="1">a</option><option value="2">b</option></select>',
      )('select');
      expect($select.val(2 as never).val()).toBe('2');
      expect(
        $('select#multi')
          .val([2, 4] as never)
          .val(),
      ).toStrictEqual(['2', '4']);
    });
  });

  describe('.removeAttr', () => {
    let $: CheerioAPI;

    beforeEach(() => {
      $ = load(fruits);
    });

    it('(key) : should remove a single attr', () => {
      const $fruits = $('#fruits');
      expect($fruits.attr('id')).not.toBeUndefined();
      $fruits.removeAttr('id');
      expect($fruits.attr('id')).toBeUndefined();
    });

    it('(key key) : should remove multiple attrs', () => {
      const $apple = $('.apple');
      $apple.attr('id', 'favorite');
      $apple.attr('size', 'small');

      expect($apple.attr('id')).toBe('favorite');
      expect($apple.attr('class')).toBe('apple');
      expect($apple.attr('size')).toBe('small');
      $apple.removeAttr('id class');
      expect($apple.attr('id')).toBeUndefined();
      expect($apple.attr('class')).toBeUndefined();
      expect($apple.attr('size')).toBe('small');
    });

    it('(key) : should return cheerio object', () => {
      const obj = $('ul').removeAttr('id');
      expect(obj).toBeInstanceOf($);
    });

    it('(key) : should skip text nodes', () => {
      const $text = load(mixedText);
      const $body = $text($text('body')[0].children);

      $body.addClass(() => 'test');

      expect($text('body').html()).toBe(
        '<a class="test">1</a>TEXT<b class="test">2</b>',
      );

      $body.removeAttr('class');

      expect($text('body').html()).toBe(mixedText);
    });
  });

  describe('.hasClass', () => {
    let $: CheerioAPI;

    beforeEach(() => {
      $ = load(fruits);
    });

    it('(valid class) : should return true', () => {
      const cls = $('.apple').hasClass('apple');
      expect(cls).toBe(true);

      expect(withClass('foo').hasClass('foo')).toBe(true);
      expect(withClass('foo bar').hasClass('foo')).toBe(true);
      expect(withClass('bar foo').hasClass('foo')).toBe(true);
      expect(withClass('bar foo bar').hasClass('foo')).toBe(true);
    });

    it('(invalid class) : should return false', () => {
      const cls = $('#fruits').hasClass('fruits');
      expect(cls).toBe(false);
      expect(withClass('foo-bar').hasClass('foo')).toBe(false);
      expect(withClass('foo-bar').hasClass('foo')).toBe(false);
      expect(withClass('foo-bar').hasClass('foo-ba')).toBe(false);
    });

    it('should check multiple classes', () => {
      // Add a class
      $('.apple').addClass('red');
      expect($('.apple').hasClass('apple')).toBe(true);
      expect($('.apple').hasClass('red')).toBe(true);

      // Remove one and test again
      $('.apple').removeClass('apple');
      expect($('li').eq(0).hasClass('apple')).toBe(false);
    });

    it('(empty string argument) : should return false', () => {
      expect(withClass('foo').hasClass('')).toBe(false);
      expect(withClass('foo bar').hasClass('')).toBe(false);
      expect(withClass('foo bar').removeClass('foo').hasClass('')).toBe(false);
    });
  });

  describe('.addClass', () => {
    let $: CheerioAPI;

    beforeEach(() => {
      $ = load(fruits);
    });

    it('(first class) : should add the class to the element', () => {
      const $fruits = $('#fruits');
      $fruits.addClass('fruits');
      const cls = $fruits.hasClass('fruits');
      expect(cls).toBe(true);
    });

    it('(single class) : should add the class to the element', () => {
      $('.apple').addClass('fruit');
      const cls = $('.apple').hasClass('fruit');
      expect(cls).toBe(true);
    });

    it('(class): adds classes to many selected items', () => {
      $('li').addClass('fruit');
      expect($('.apple').hasClass('fruit')).toBe(true);
      expect($('.orange').hasClass('fruit')).toBe(true);
      expect($('.pear').hasClass('fruit')).toBe(true);

      // Mixed with text nodes
      const $red = $('<html>\n<ul id=one>\n</ul>\t</html>').addClass('red');
      expect($red).toHaveLength(3);
      expect($red[0].type).toBe('text');
      expect($red[1].type).toBe('tag');
      expect($red[2].type).toBe('text');
      expect($red.hasClass('red')).toBe(true);
    });

    it('(class class class) : should add multiple classes to the element', () => {
      $('.apple').addClass('fruit red tasty');
      expect($('.apple').hasClass('apple')).toBe(true);
      expect($('.apple').hasClass('fruit')).toBe(true);
      expect($('.apple').hasClass('red')).toBe(true);
      expect($('.apple').hasClass('tasty')).toBe(true);
    });

    it('(fn) : should add classes returned from the function', () => {
      const $fruits = $('#fruits').children().add($('#fruits'));
      const args: [i: number, className: string][] = [];
      const thisVals: Element[] = [];
      const toAdd = ['main', 'apple red', '', undefined];

      $fruits.addClass(function (...myArgs) {
        args.push(myArgs);
        thisVals.push(this);
        return toAdd[myArgs[0]];
      });

      expect(args).toStrictEqual([
        [0, ''],
        [1, 'apple'],
        [2, 'orange'],
        [3, 'pear'],
      ]);
      expect(thisVals).toStrictEqual([
        $fruits[0],
        $fruits[1],
        $fruits[2],
        $fruits[3],
      ]);
      expect($fruits.eq(0).hasClass('main')).toBe(true);
      expect($fruits.eq(0).hasClass('apple')).toBe(false);
      expect($fruits.eq(1).hasClass('apple')).toBe(true);
      expect($fruits.eq(1).hasClass('red')).toBe(true);
      expect($fruits.eq(2).hasClass('orange')).toBe(true);
      expect($fruits.eq(3).hasClass('pear')).toBe(true);
    });
  });

  describe('.removeClass', () => {
    let $: CheerioAPI;

    beforeEach(() => {
      $ = load(fruits);
    });

    it('() : should remove all the classes', () => {
      $('.pear').addClass('fruit');
      $('.pear').removeClass();
      expect($('.pear').attr('class')).toBeUndefined();
    });

    it('("") : should not modify class list', () => {
      const $fruits = $('#fruits');
      $fruits.children().removeClass('');
      expect($('.apple')).toHaveLength(1);
    });

    it('(invalid class) : should not remove anything', () => {
      $('.pear').removeClass('fruit');
      expect($('.pear').hasClass('pear')).toBe(true);
    });

    it('(no class attribute) : should not throw an exception', () => {
      const $vegetables = cheerio(vegetables);

      expect(() => {
        $('li', $vegetables).removeClass('vegetable');
      }).not.toThrow();
    });

    it('(single class) : should remove a single class from the element', () => {
      $('.pear').addClass('fruit');
      expect($('.pear').hasClass('fruit')).toBe(true);
      $('.pear').removeClass('fruit');
      expect($('.pear').hasClass('fruit')).toBe(false);
      expect($('.pear').hasClass('pear')).toBe(true);

      // Remove one class from set
      const $li = $('li').removeClass('orange');
      expect($li.eq(0).attr('class')).toBe('apple');
      expect($li.eq(1).attr('class')).toBe('');
      expect($li.eq(2).attr('class')).toBe('pear');

      // Mixed with text nodes
      const $red = $('<html>\n<ul class=one>\n</ul>\t</html>').removeClass(
        'one',
      );
      expect($red).toHaveLength(3);
      expect($red[0].type).toBe('text');
      expect($red[1].type).toBe('tag');
      expect($red[2].type).toBe('text');
      expect($red.eq(1).attr('class')).toBe('');
      expect($red.eq(1).prop('tagName')).toBe('UL');
    });

    it('(single class) : should remove a single class from multiple classes on the element', () => {
      $('.pear').addClass('fruit green tasty');
      expect($('.pear').hasClass('fruit')).toBe(true);
      expect($('.pear').hasClass('green')).toBe(true);
      expect($('.pear').hasClass('tasty')).toBe(true);

      $('.pear').removeClass('green');
      expect($('.pear').hasClass('fruit')).toBe(true);
      expect($('.pear').hasClass('green')).toBe(false);
      expect($('.pear').hasClass('tasty')).toBe(true);
    });

    it('(class class class) : should remove multiple classes from the element', () => {
      $('.apple').addClass('fruit red tasty');
      expect($('.apple').hasClass('apple')).toBe(true);
      expect($('.apple').hasClass('fruit')).toBe(true);
      expect($('.apple').hasClass('red')).toBe(true);
      expect($('.apple').hasClass('tasty')).toBe(true);

      $('.apple').removeClass('apple red tasty');
      expect($('.fruit').hasClass('apple')).toBe(false);
      expect($('.fruit').hasClass('red')).toBe(false);
      expect($('.fruit').hasClass('tasty')).toBe(false);
      expect($('.fruit').hasClass('fruit')).toBe(true);
    });

    it('(class) : should remove all occurrences of a class name', () => {
      const $div = cheerio('<div class="x x y x z"></div>');
      expect($div.removeClass('x').hasClass('x')).toBe(false);
    });

    it('(fn) : should remove classes returned from the function', () => {
      const $fruits = $('#fruits').children();
      const args: [number, string][] = [];
      const thisVals: Element[] = [];
      const toAdd = ['apple red', '', undefined];

      $fruits.removeClass(function (...myArgs) {
        args.push(myArgs);
        thisVals.push(this);
        return toAdd[myArgs[0]];
      });

      expect(args).toStrictEqual([
        [0, 'apple'],
        [1, 'orange'],
        [2, 'pear'],
      ]);
      expect(thisVals).toStrictEqual([$fruits[0], $fruits[1], $fruits[2]]);
      expect($fruits.eq(0).hasClass('apple')).toBe(false);
      expect($fruits.eq(0).hasClass('red')).toBe(false);
      expect($fruits.eq(1).hasClass('orange')).toBe(true);
      expect($fruits.eq(2).hasClass('pear')).toBe(true);
    });

    it('(fn) : should no op elements without attributes', () => {
      const $inputs = $(inputs);
      const val = $inputs.removeClass(() => 'tasty');
      expect(val).toHaveLength(17);
    });

    it('(fn) : should skip text nodes', () => {
      const $text = load(mixedText);
      const $body = $text($text('body')[0].children);

      $body.addClass(() => 'test');

      expect($text('body').html()).toBe(
        '<a class="test">1</a>TEXT<b class="test">2</b>',
      );

      $body.removeClass(() => 'test');

      expect($text('body').html()).toBe(
        '<a class="">1</a>TEXT<b class="">2</b>',
      );
    });
  });

  describe('.toggleClass', () => {
    let $: CheerioAPI;

    beforeEach(() => {
      $ = load(fruits);
    });

    it('(class class) : should toggle multiple classes from the element', () => {
      $('.apple').addClass('fruit');
      expect($('.apple').hasClass('apple')).toBe(true);
      expect($('.apple').hasClass('fruit')).toBe(true);
      expect($('.apple').hasClass('red')).toBe(false);

      $('.apple').toggleClass('apple red');
      expect($('.fruit').hasClass('apple')).toBe(false);
      expect($('.fruit').hasClass('red')).toBe(true);
      expect($('.fruit').hasClass('fruit')).toBe(true);

      // Mixed with text nodes
      const $red = $('<html>\n<ul class=one>\n</ul>\t</html>').toggleClass(
        'red',
      );
      expect($red).toHaveLength(3);
      expect($red.hasClass('red')).toBe(true);
      expect($red.hasClass('one')).toBe(true);
      $red.toggleClass('one');
      expect($red.hasClass('red')).toBe(true);
      expect($red.hasClass('one')).toBe(false);
    });

    it('(class class, true) : should add multiple classes to the element', () => {
      $('.apple').addClass('fruit');
      expect($('.apple').hasClass('apple')).toBe(true);
      expect($('.apple').hasClass('fruit')).toBe(true);
      expect($('.apple').hasClass('red')).toBe(false);

      $('.apple').toggleClass('apple red', true);
      expect($('.fruit').hasClass('apple')).toBe(true);
      expect($('.fruit').hasClass('red')).toBe(true);
      expect($('.fruit').hasClass('fruit')).toBe(true);
    });

    it('(class true) : should add only one instance of class', () => {
      $('.apple').toggleClass('tasty', true);
      $('.apple').toggleClass('tasty', true);
      expect($('.apple').attr('class')).toMatch(/tasty/g);
    });

    it('(class class, false) : should remove multiple classes from the element', () => {
      $('.apple').addClass('fruit');
      expect($('.apple').hasClass('apple')).toBe(true);
      expect($('.apple').hasClass('fruit')).toBe(true);
      expect($('.apple').hasClass('red')).toBe(false);

      $('.apple').toggleClass('apple red', false);
      expect($('.fruit').hasClass('apple')).toBe(false);
      expect($('.fruit').hasClass('red')).toBe(false);
      expect($('.fruit').hasClass('fruit')).toBe(true);
    });

    it('(fn) : should toggle classes returned from the function', () => {
      const $ = load(food);

      $('.apple').addClass('fruit');
      $('.carrot').addClass('vegetable');
      expect($('.apple').hasClass('fruit')).toBe(true);
      expect($('.apple').hasClass('vegetable')).toBe(false);
      expect($('.orange').hasClass('fruit')).toBe(false);
      expect($('.orange').hasClass('vegetable')).toBe(false);
      expect($('.carrot').hasClass('fruit')).toBe(false);
      expect($('.carrot').hasClass('vegetable')).toBe(true);
      expect($('.sweetcorn').hasClass('fruit')).toBe(false);
      expect($('.sweetcorn').hasClass('vegetable')).toBe(false);

      $('li').toggleClass(function () {
        return $(this).parent().is('#fruits') ? 'fruit' : 'vegetable';
      });
      expect($('.apple').hasClass('fruit')).toBe(false);
      expect($('.apple').hasClass('vegetable')).toBe(false);
      expect($('.orange').hasClass('fruit')).toBe(true);
      expect($('.orange').hasClass('vegetable')).toBe(false);
      expect($('.carrot').hasClass('fruit')).toBe(false);
      expect($('.carrot').hasClass('vegetable')).toBe(false);
      expect($('.sweetcorn').hasClass('fruit')).toBe(false);
      expect($('.sweetcorn').hasClass('vegetable')).toBe(true);
    });

    it('(fn) : should work with no initial class attribute', () => {
      const $inputs = load(inputs);
      $inputs('input, select').toggleClass(function () {
        return $inputs(this).get(0)!.tagName === 'select'
          ? 'selectable'
          : 'inputable';
      });
      expect($inputs('.selectable')).toHaveLength(6);
      expect($inputs('.inputable')).toHaveLength(9);
    });

    it('(fn) : should skip text nodes', () => {
      const $text = load(mixedText);
      const $body = $text($text('body')[0].children);

      $body.toggleClass(() => 'test');

      expect($text('body').html()).toBe(
        '<a class="test">1</a>TEXT<b class="test">2</b>',
      );

      $body.toggleClass(() => 'test');

      expect($text('body').html()).toBe(
        '<a class="">1</a>TEXT<b class="">2</b>',
      );
    });

    it('(invalid) : should be a no-op for invalid inputs', () => {
      const original = $('.apple');
      const testAgainst = original.attr('class');
      expect(original.toggleClass().attr('class')).toStrictEqual(testAgainst);

      for (const value of [undefined, true, false, null, 0, 1, {}]) {
        expect(
          original.toggleClass(value as never).attr('class'),
        ).toStrictEqual(testAgainst);
      }
    });
  });
});
