import { Element } from 'domhandler';
import { beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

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
import { htmlUri } from '../constants.js';
import { type Cheerio, type CheerioAPI, load } from '../index.js';

function withClass(attr: string) {
  return cheerio(`<div class="${attr}"></div>`);
}

function setMap(
  $items: Cheerio<Element>,
  method: 'attr' | 'prop',
  map: Record<string, string>,
) {
  if (method === 'attr') $items.attr(map);
  else $items.prop(map);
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

    it('(valid key) : should keep the value of the enumerated `hidden` attribute', () => {
      const $el = $(
        '<div hidden="until-found"></div><div hidden></div><div></div>',
      );

      expect($el.eq(0).attr('hidden')).toBe('until-found');
      expect($el.eq(1).attr('hidden')).toBe('hidden');
      expect($el.eq(2).attr('hidden')).toBeUndefined();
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
      expect($src).toHaveProperty('length', 0);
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

    it('(key, function) : should leave the attribute unchanged when the function returns undefined', () => {
      const $links = load('<a href="/a"></a><a href="//b.c"></a><a></a>')('a');
      $links.attr('href', (_, href) =>
        href === '/a' ? `http://a.b${href}` : undefined,
      );
      expect($links.map((_, el) => $.html(el)).get()).toEqual([
        '<a href="http://a.b/a"></a>',
        '<a href="//b.c"></a>',
        '<a></a>',
      ]);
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

    it.each([
      '',
      'a hidden',
      'a\thidden',
      'a\nhidden',
      'a\fhidden',
      'a\rhidden',
      'a\0hidden',
      'a/hidden',
      'hidden=1',
      'a><b',
    ])('(key, value) : should not set the invalid name %j', (name) => {
      const $img = $('<img src="x">').attr(name, 'v');
      expect($img.prop('outerHTML')).toBe('<img src="x">');
      expect($img.attr()).toEqual({ src: 'x' });
    });

    it('(key, null) : should remove an attribute with an invalid name', () => {
      const $div = $('<div =x=2 id="a"></div>').attr('=x', null);
      expect($div.attr()).toEqual({ id: 'a' });
    });

    it('(map) : should skip invalid names and still remove them', () => {
      const $div = $('<div =x=2></div>').attr({
        '=x': null,
        '@click': 'a',
        'a hidden': 'b',
        ':class': 'c',
        'x-on:click.prevent': 'd',
        '*ngIf': 'e',
      });
      // HTML elements store new names lowercased, as `setAttribute()` does.
      expect($div.attr()).toEqual({
        '@click': 'a',
        ':class': 'c',
        'x-on:click.prevent': 'd',
        '*ngif': 'e',
      });
    });

    it.each(['attr', 'prop'] as const)(
      '(map) : %s should read map getters once per element',
      (method) => {
        let reads = 0;
        const map = {
          get 'data-n'() {
            reads++;
            return 'n';
          },
        };
        // Guards per-element reads against snapshotting the map once per call.
        const $items = $('li').slice(0, 2);
        setMap($items, method, map);
        expect(reads).toBe(2);
        expect($items.map((_, el) => $(el).attr('data-n')).get()).toEqual([
          'n',
          'n',
        ]);
      },
    );

    it.each(['attr', 'prop'] as const)(
      '(map) : %s should read all values of an element before writing it',
      (method) => {
        const $items = $('li').slice(0, 2).attr('data-a', 'before');
        const seen: (string | undefined)[] = [];
        setMap($items, method, {
          'data-a': 'after',
          get 'data-b'() {
            seen.push($items.eq(seen.length).attr('data-a'));
            return 'b';
          },
        });
        expect(seen).toEqual(['before', 'before']);
      },
    );

    it.each(['attr', 'prop'] as const)(
      '(map) : %s should set keys a getter adds on later elements',
      (method) => {
        const map: Record<string, string> = {
          get 'data-a'() {
            map['data-b'] = 'b';
            return 'a';
          },
        };
        const $items = $('li').slice(0, 2);
        setMap($items, method, map);
        expect(
          $items.map((_, el) => $(el).attr('data-b') ?? '-').get(),
        ).toEqual(['-', 'b']);
      },
    );

    it.each(['attr', 'prop'] as const)(
      '(map) : %s should skip keys a getter deletes',
      (method) => {
        const map: Record<string, string> = {
          get 'data-a'() {
            delete map['data-b'];
            return 'a';
          },
          'data-b': 'b',
        };
        const $items = $('li').slice(0, 2);
        setMap($items, method, map);
        expect(
          $items.map((_, el) => $(el).attr('data-b') ?? '-').get(),
        ).toEqual(['-', '-']);
      },
    );

    it.each(['attr', 'prop'] as const)(
      '(map) : %s should check names a getter adds',
      (method) => {
        const map: Record<string, string> = {
          'data-b': 'b',
          get 'data-a'() {
            delete map['data-b'];
            map['a b'] = 'c';
            return 'a';
          },
        };
        const $items = $('li').slice(0, 2);
        setMap($items, method, map);
        expect($items.map((_, el) => $(el).attr('a b') ?? '-').get()).toEqual([
          '-',
          '-',
        ]);
      },
    );

    it.each(['attr', 'prop'] as const)(
      '(map) : %s should leave elements a getter adds to the selection',
      (method) => {
        const [first, second] = $('li').toArray();
        const $items = $(first);
        setMap($items, method, {
          get 'data-a'() {
            if ($items.length === 1) Array.prototype.push.call($items, second);
            return 'a';
          },
        });
        expect($items).toHaveLength(2);
        expect($(second).attr('data-a')).toBeUndefined();
      },
    );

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

    it.each([1, 2])(
      '(map) : should leave attributes with undefined values unchanged on %i element(s)',
      (count) => {
        const $items = $('li').slice(0, count).attr('title', 'fruit');
        $items.attr({ title: undefined, lang: undefined, id: 'set' });
        for (const el of $items) {
          expect($(el).attr('title')).toBe('fruit');
          expect($(el).attr('lang')).toBeUndefined();
          expect($(el).attr('id')).toBe('set');
        }
      },
    );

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

    it('(tagName/nodeName) : should only upper-case HTML elements in an HTML document', () => {
      const html = load(
        '<svg><foreignObject></foreignObject></svg><math><mi>x</mi></math><div></div>',
      );
      expect(html('svg').prop('tagName')).toBe('svg');
      expect(html('svg').children().prop('tagName')).toBe('foreignObject');
      expect(html('svg').children().prop('nodeName')).toBe('foreignObject');
      expect(html('mi').prop('tagName')).toBe('mi');
      expect(html('div').prop('tagName')).toBe('DIV');
      expect(html('div').prop('nodeName')).toBe('DIV');
      const xmlDiv = html(html('div')[0], null, undefined, { xml: true });
      expect(xmlDiv.prop('tagName')).toBe('DIV');
      expect(xmlDiv.prop('nodeName')).toBe('DIV');

      // Elements from htmlparser2 follow the selection's mode.
      const lax = load('<div></div>', { xml: { xmlMode: false } });
      expect(lax('div').prop('tagName')).toBe('DIV');
      const laxAsXml = lax(lax('div')[0], null, undefined, { xml: true });
      expect(laxAsXml.prop('tagName')).toBe('div');

      const xml = load('<feed><Entry/><div/></feed>', { xml: true });
      expect(xml('Entry').prop('tagName')).toBe('Entry');
      expect(xml('Entry').prop('nodeName')).toBe('Entry');
      expect(xml('div').prop('tagName')).toBe('div');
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

    it('(valid key) : should return the `until-found` state of `hidden`', () => {
      const $el = $(
        '<div hidden="until-found"></div><div hidden></div><div hidden=""></div><div></div>',
      );

      expect($el.eq(0).prop('hidden')).toBe('until-found');
      expect($el.eq(1).prop('hidden')).toBe(true);
      expect($el.eq(2).prop('hidden')).toBe(true);
      expect($el.eq(3).prop('hidden')).toBe(false);
    });

    it('(valid key) : should match `until-found` without changing the attribute', () => {
      const $el = $('<div hidden="Until-Found"></div>');

      expect($el.prop('hidden')).toBe('until-found');
      expect($el.attr('hidden')).toBe('until-found');
    });

    it('(key, value) : should set the `until-found` state of `hidden`', () => {
      const $el = $('<div></div>');

      $el.prop('hidden', 'until-found');
      expect($el.prop('hidden')).toBe('until-found');
      expect($el.attr('hidden')).toBe('until-found');

      $el.prop('hidden', true);
      expect($el.prop('hidden')).toBe(true);
      expect($el.attr('hidden')).toBe('hidden');

      $el.prop('hidden', false);
      expect($el.prop('hidden')).toBe(false);
      expect($el.attr('hidden')).toBeUndefined();
    });

    it('should fold the attribute name for `HIDDEN` on HTML elements', () => {
      for (const name of ['HIDDEN', 'Hidden', 'hidden']) {
        const $read = $('<div hidden="until-found"></div><div hidden></div>');

        expect($read.eq(0).attr(name)).toBe('until-found');
        expect($read.eq(0).prop(name)).toBe('until-found');
        expect($read.eq(1).attr(name)).toBe('hidden');
        expect($read.eq(1).prop(name)).toBe(true);

        const $write = $('<div></div>');
        $write.attr(name, 'until-found');
        expect($write.attr()).toEqual({ hidden: 'until-found' });
        $write.prop(name, true);
        expect($write.attr()).toEqual({ hidden: '' });
        $write.prop(name, 'until-found');
        expect($write.attr()).toEqual({ hidden: 'until-found' });
        $write.removeAttr(name);
        expect($write.attr()).toEqual({});
      }
    });

    it('should keep `hidden` names exact with htmlparser2', () => {
      const $el = $.load('<div hidden="until-found"></div>', {
        xml: { xmlMode: false },
      })('div');

      expect($el.attr('hidden')).toBe('until-found');
      expect($el.prop('hidden')).toBe('until-found');
      for (const name of ['HIDDEN', 'Hidden']) {
        expect($el.attr(name)).toBeUndefined();
        expect($el.prop(name)).toBe(false);
      }

      $el.prop('HIDDEN', true);
      expect($el.attr()).toEqual({ hidden: 'until-found', HIDDEN: '' });
      $el.removeAttr('HIDDEN');
      expect($el.attr()).toEqual({ hidden: 'until-found' });
    });

    it('should keep `hidden` names exact in XML mode', () => {
      for (const name of ['HIDDEN', 'Hidden', 'hidden']) {
        const $el = $.load(`<div ${name}="until-found"/>`, {
          xml: true,
        })('div');

        for (const read of ['HIDDEN', 'Hidden', 'hidden']) {
          const written = read === name ? 'until-found' : undefined;
          expect($el.attr(read)).toBe(written);
          expect($el.prop(read)).toBe(written);
        }

        $el.attr(name, 'written');
        expect($el.attr()).toEqual({ [name]: 'written' });
        $el.prop(name, 'until-found');
        expect($el.attr()).toEqual({ [name]: 'until-found' });
        $el.removeAttr(name);
        expect($el.attr()).toEqual({});
      }
    });

    it('(key, value) : should normalize values when setting `hidden`', () => {
      const $el = $('<div></div>');

      $el.prop('hidden', 'UNTIL-FOUND');
      expect($el.prop('hidden')).toBe('until-found');
      expect($el.attr('hidden')).toBe('until-found');

      $el.prop('hidden', 'false');
      expect($el.prop('hidden')).toBe(true);
      expect($el.attr('hidden')).toBe('hidden');
    });

    it('should recognize a boxed `until-found` string when setting `hidden`', () => {
      const $el = $('<div></div>');

      $el.prop({ hidden: new Object('UNTIL-FOUND') as never });
      expect($el.prop('hidden')).toBe('until-found');
      expect($el.attr('hidden')).toBe('until-found');
    });

    it('should reject a symbol without changing `hidden`', () => {
      const $el = $('<div hidden="until-found"></div>');

      expect(() => $el.prop({ hidden: Symbol('hidden') as never })).toThrow(
        TypeError,
      );
      expect($el.attr('hidden')).toBe('until-found');
    });

    it.each([[''], [0], [Number.NaN], [null], [[]]])(
      'should remove the `hidden` attribute when set to %o',
      (hidden) => {
        const $el = $('<div hidden></div>');

        $el.prop({ hidden });
        expect($el.prop('hidden')).toBe(false);
        expect($el.attr('hidden')).toBeUndefined();
      },
    );

    it("(bool) shouldn't treat `hidden` differently in XML mode", () => {
      const $xml = $.load('<div hidden="until-found"/>', {
        xml: true,
      })('div');

      expect($xml.attr('hidden')).toBe('until-found');
      expect($xml.prop('hidden')).toBe('until-found');
    });

    it('(key, value) : should update namespace', () => {
      const imgs = $('<img>\n\n<img>\n\n<img>');
      imgs.prop('src', '#').prop('namespace', htmlUri);
      expect(imgs.prop('namespace')).toBe(htmlUri);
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

    it('(key, value) : should not set the read-only tagName and nodeName aliases', () => {
      checkbox.prop('tagName', 'script');
      checkbox.prop('nodeName', 'script');
      expect(checkbox.prop('tagName')).toBe('INPUT');
      expect(checkbox.attr('nodeName')).toBeUndefined();
    });

    it('(key, value) : should not set an invalid attribute name', () => {
      checkbox.prop('a hidden', 'x');
      expect(checkbox.attr('a hidden')).toBeUndefined();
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

    it('(key, function) : should pass the current value with the property type', () => {
      const img = $('<img src="a.png">');
      img.prop('attribs', (_, attribs) => {
        expectTypeOf(attribs).toEqualTypeOf<Record<string, string>>();
        return { ...attribs, alt: 'A' };
      });
      expect(img.attr('alt')).toBe('A');
    });

    it('(key, function) : should pass the attribute value for `name` and `type`', () => {
      const input = $('<input type="checkbox">');
      input.prop('name', (_, name) => {
        expectTypeOf(name).toEqualTypeOf<string | undefined>();
        return name ?? 'unnamed';
      });
      input.prop('type', (_, type) => {
        expectTypeOf(type).toEqualTypeOf<string | undefined>();
        return type === 'checkbox' ? 'radio' : 'text';
      });
      expect(input.attr('name')).toBe('unnamed');
      expect(input.attr('type')).toBe('radio');
    });

    it('(key, function) : should pass an XML `sourceCodeLocation` attribute', () => {
      const $xml = load('<item sourceCodeLocation="caption"/>', { xml: true });
      $xml('item').prop('sourceCodeLocation', (_, value) => {
        expectTypeOf(value).toEqualTypeOf<
          Element['sourceCodeLocation'] | string
        >();
        expect(value).toBe('caption');
        return value;
      });
    });

    it('(key, function) : should pass XML attributes for missing fields on a supplied element', () => {
      type CurrentValue = Record<string, string> | string | undefined;
      const el = new Element('item', {
        'x-attribsNamespace': 'a',
        'x-attribsPrefix': 'b',
      });
      delete el['x-attribsNamespace'];
      delete el['x-attribsPrefix'];
      const item = load(el, { xml: true })('item');
      expect.assertions(2);
      item.prop('x-attribsNamespace', (_, value) => {
        expectTypeOf(value).toEqualTypeOf<CurrentValue>();
        expect(value).toBe('a');
        return value;
      });
      item.prop('x-attribsPrefix', (_, value) => {
        expectTypeOf(value).toEqualTypeOf<CurrentValue>();
        expect(value).toBe('b');
        return value;
      });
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

    it('("href") : should resolve all elements that reflect `href`', () => {
      const $ = load(
        `
          <a id="1" href="a.html">link</a>
          <area id="2" href="area.html">
          <link id="3" href="style.css">
          <base id="4" href="base.html">
        `,
        { baseURI: 'http://example.com/page/1' },
      );

      expect($('#1').prop('href')).toBe('http://example.com/page/a.html');
      expect($('#2').prop('href')).toBe('http://example.com/page/area.html');
      expect($('#3').prop('href')).toBe('http://example.com/page/style.css');
      expect($('#4').prop('href')).toBe('http://example.com/page/base.html');

      // XML elements reflect no URLs; `a` and `link` resolve all the same.
      const $xml = load('<area href="area.html"/><a href="a.html"/>', {
        baseURI: 'http://example.com/page/1',
        xml: true,
      });

      expect($xml('area').prop('href')).toBe('area.html');
      expect($xml('a').prop('href')).toBe('http://example.com/page/a.html');
    });

    it('("src") : should resolve all elements that reflect `src`', () => {
      const $ = load(
        `
          <script id="1" src="app.js"></script>
          <embed id="2" src="movie.swf">
          <track id="3" src="subs.vtt">
          <input id="4" type="image" src="button.png">
          <video id="5" src="movie.mp4"></video>
          <svg><script id="6" src="icon.js"></script></svg>
          <script id="7" src="http://"></script>
        `,
        { baseURI: 'http://example.com/page/1' },
      );

      expect($('#1').prop('src')).toBe('http://example.com/page/app.js');
      expect($('#2').prop('src')).toBe('http://example.com/page/movie.swf');
      expect($('#3').prop('src')).toBe('http://example.com/page/subs.vtt');
      expect($('#4').prop('src')).toBe('http://example.com/page/button.png');
      expect($('#5').prop('src')).toBe('http://example.com/page/movie.mp4');
      // An SVG `<script>` has no URL property.
      expect($('#6').prop('src')).toBe('icon.js');
      expect($('#7').prop('src')).toBe('http://');

      // In HTML mode, every element htmlparser2 builds counts as HTML.
      const $htmlparser2 = load('<script src="app.js"></script>', {
        baseURI: 'http://example.com/page/1',
        xml: { xmlMode: false },
      });

      expect($htmlparser2('script').prop('src')).toBe(
        'http://example.com/page/app.js',
      );

      // XML elements reflect no URLs; `img` resolves all the same.
      const $xml = load('<script src="app.js"/><img src="image.png"/>', {
        baseURI: 'http://example.com/page/1',
        xml: true,
      });

      expect($xml('script').prop('src')).toBe('app.js');
      expect($xml('img').prop('src')).toBe('http://example.com/page/image.png');

      $('#1').prop('namespace', null);
      expect($('#1').prop('src')).toBe('app.js');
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
      expect(a.data('balls')).toBe('giandor');
      expect(b.data('snack')).toBe('chocoletti');
    });

    it('(key, value) : should set data for all elements in the selection', () => {
      $('li').data('foo', 'bar');

      expect($('li').eq(0).data('foo')).toBe('bar');
      expect($('li').eq(1).data('foo')).toBe('bar');
      expect($('li').eq(2).data('foo')).toBe('bar');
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
        expect($el.data('null')).toBeNull();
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

    it.each([
      ['data-foo_bar', 'foo_bar'],
      ['data-a.b', 'a.b'],
      ['data-foo--1', 'foo--1'],
      ['data-Ä_b', 'Ä_b'],
      ['data-foo-', 'foo-'],
    ])('() : should read %s as the key %s', (attr, key) => {
      const html = `<div ${attr}="v"></div>`;

      expect(Object.keys(load(html)('div').data())).toStrictEqual([key]);
      expect(load(html)('div').data(key)).toBe('v');
    });

    it('() : should keep the key of data-__proto__ as an own property', () => {
      const html = `<div data-__proto__='{"admin":true}'></div>`;

      expect(Object.entries(load(html)('div').data())).toStrictEqual([
        ['__proto__', { admin: true }],
      ]);

      const $el = load(html)('div');

      expect($el.data('__proto__')).toStrictEqual({ admin: true });
      expect($el.data()).not.toHaveProperty('admin');
    });

    it('(key, value), (map) : should store the key __proto__ as an own property', () => {
      const $ = load('<a></a><b></b>');
      $('a').data('__proto__', { admin: false });
      Object.seal($('a').data());
      $('a').data('__proto__', { admin: true });
      $('a, b').data($('a').data());

      expect(Object.entries($('b').data())).toStrictEqual([
        ['__proto__', { admin: true }],
      ]);
    });

    it('(map) : should copy only enumerable keys next to the key __proto__', () => {
      const $a = load('<a></a>')('a');
      const key = Symbol('key');
      $a.data(Object.defineProperty({ [key]: 1 }, '__proto__', { value: 2 }));

      expect($a.data()).toStrictEqual({ [key]: 1 });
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
      expect(val).toBeDefined();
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

    it('(values): on checkboxes should check the matching values', () => {
      const $boxes = load(
        '<input type="checkbox" value="1" checked>' +
          '<input type="checkbox" value="2">' +
          '<input type="checkbox" value="3">',
      )('input');
      $boxes.val(['2', '3']);
      expect(
        $boxes.map((_, el) => el.attribs['checked'] !== undefined).get(),
      ).toStrictEqual([false, true, true]);
      // The value attributes themselves are left alone.
      expect($boxes.map((_, el) => el.attribs['value']).get()).toStrictEqual([
        '1',
        '2',
        '3',
      ]);
    });

    it('(values): on radios should check the matching value', () => {
      const $radios = load(
        '<input type="radio" name="r" value="a">' +
          '<input type="radio" name="r" value="b" checked>',
      )('input');
      $radios.val(['a']);
      expect(
        $radios.map((_, el) => el.attribs['checked'] !== undefined).get(),
      ).toStrictEqual([true, false]);
    });

    it('(values): on a valueless checkbox should match "on"', () => {
      const $box = load('<input type="checkbox">')('input');
      $box.val(['on']);
      expect($box.attr('checked')).toBeDefined();
      $box.val([]);
      expect($box.attr('checked')).toBeUndefined();
    });

    it('(undefined): on an input should keep the value attribute', () => {
      const $input = load('<input value="a">')('input');
      $input.val(undefined as unknown as string);
      expect($input.attr('value')).toBe('a');
    });

    it('(values): should treat an uppercase CHECKBOX type as the getter does', () => {
      const $ = load('<form><input type="CHECKBOX" name="c" checked></form>');
      $('input').val(['on']);
      expect($('form').serialize()).toBe('c=on');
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
      expect($fruits.attr('id')).toBeDefined();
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

  describe('class separators', () => {
    it.each(['\v', '\u{A0}'])('should not split a class name on %j', (ch) => {
      expect(load(`<p class="a${ch}b"></p>`)('p').hasClass('b')).toBe(false);
    });

    it('should keep a non-breaking space at either end of a class name', () => {
      const $p = load('<p class="\u{A0}a"></p><p></p>')('p');

      $p.removeClass('a').addClass('b\u{A0}');

      expect($p.eq(0).attr('class')).toBe('\u{A0}a b\u{A0}');
      expect($p.eq(1).attr('class')).toBe('b\u{A0}');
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

    it.each([
      ['a\tb\nc', 'b d', 'a\tb\nc d'],
      ['a ', ' b', 'a b'],
    ])(
      '(class) : should add missing classes after one space: %j, %j',
      (before, added, after) => {
        const $p = load('<p></p>')('p').attr('class', before);
        expect($p.addClass(added).attr('class')).toBe(after);
      },
    );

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

    it('([class, class]) : should add classes from an array', () => {
      $('.apple').addClass(['fruit', 'red tasty', 'fruit', '']);
      expect($('.apple').attr('class')).toBe('apple fruit red tasty');

      const $div = cheerio('<div>').addClass([' ']).addClass([]);
      expect($div.attr('class')).toBeUndefined();
    });

    it('(fn) : should add classes from an array returned by the function', () => {
      $('.apple').addClass(() => ['fruit', 'red']);
      expect($('.apple').attr('class')).toBe('apple fruit red');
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
      expect(withClass('a  b').removeClass('c').attr('class')).toBe('a  b');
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

    it('(class) : should remove many occurrences in linear time', () => {
      const n = 2000;
      const $div = cheerio(`<div class="${'a b '.repeat(n)}"></div>`);
      const proto = Array.prototype as unknown as Record<
        'filter' | 'includes' | 'indexOf' | 'splice',
        (...args: unknown[]) => unknown
      >;
      // Elements that array scans and splices pass over.
      let work = 0;
      const keys = ['filter', 'includes', 'indexOf', 'splice'] as const;
      const spies = keys.map((key) => {
        const original = proto[key];
        return vi.spyOn(proto, key).mockImplementation(function (
          this: unknown[],
          ...args
        ) {
          work += this.length;
          return original.apply(this, args);
        });
      });
      try {
        $div.removeClass('b');
      } finally {
        for (const spy of spies) spy.mockRestore();
      }
      expect($div.attr('class')).toBe('a '.repeat(n).trim());
      expect(work).toBeLessThan(n * 10);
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

    it('([class, class]) : should remove classes from an array', () => {
      $('.apple').addClass('fruit red tasty');
      $('.apple').removeClass(['apple', 'red tasty']);
      expect($('.fruit').attr('class')).toBe('fruit');

      // Empty array differs from no argument, which removes every class.
      $('.fruit').removeClass([]);
      expect($('.fruit').attr('class')).toBe('fruit');
    });

    it('(fn) : should remove classes from an array returned by the function', () => {
      $('.apple').addClass('fruit red');
      $('.apple').removeClass(() => ['apple', 'red']);
      expect($('.fruit').attr('class')).toBe('fruit');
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
      expect($('.apple').attr('class')).toMatch(/tasty/gu);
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

    it('([class, class]) : should toggle classes from an array', () => {
      $('.apple').addClass('fruit');
      $('.apple').toggleClass(['apple', 'red']);
      expect($('.fruit').attr('class')).toBe('fruit red');

      $('.fruit').toggleClass(['fruit', 'tasty'], true);
      expect($('.fruit').attr('class')).toBe('fruit red tasty');

      const $div = cheerio('<div>').toggleClass([' ']).toggleClass([]);
      expect($div.attr('class')).toBeUndefined();
    });

    it('(fn) : should toggle classes from an array returned by the function', () => {
      $('.apple').toggleClass(() => ['apple', 'red']);
      expect($('.red').attr('class')).toBe('red');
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

    it('(class) : should remove every occurrence of a duplicated class', () => {
      const $p = load('<p class="a b a c"></p>')('p');

      $p.toggleClass('a');

      expect($p.attr('class')).toBe('b c');
    });
  });
});
