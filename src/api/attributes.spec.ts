import { Element } from 'domhandler';
import { beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

import {
  cheerio,
  chocolates,
  fruits,
  inputs,
  mixedText,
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

    it('(valid key) : valid attr should get name when boolean', () => {
      const attr = $('<input name=email autofocus>').attr('autofocus');
      expect(attr).toBe('autofocus');
    });

    it('(key, value) : should set one attr', () => {
      const $pear = $('.pear').attr('id', 'pear');
      expect($('#pear')).toHaveLength(1);
      expect($pear).toBeInstanceOf($);
    });

    it('(key, value) : should return an empty object for an empty object', () => {
      const $src = $().attr('key', 'value');
      expect($src).toHaveProperty('length', 0);
      expect($src[0]).toBeUndefined();
    });

    it('(map, val) : should throw with wrong combination of arguments', () => {
      expect(() =>
        $('.apple').attr({ id: 'apple' } as never, () => ''),
      ).toThrow('Bad combination of arguments.');
    });

    it('(key, function) : should pass the index and the current value', () => {
      $('#fruits').attr('id', (index, value) => `${value}-${index}`);
      expect($('ul').attr('id')).toBe('fruits-0');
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
      const $apple = $('<a>').attr('href', '"><script>');
      expect($apple.attr('href')).toBe('"><script>');
      expect($apple.prop('outerHTML')).toBe(
        '<a href="&quot;&gt;&lt;script&gt;"></a>',
      );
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

    it('(key) : should get and remove names that only contain a boolean one', () => {
      const $el = $('<a data-checked="yes" checkedby="me"></a>');
      expect($el.attr('data-checked')).toBe('yes');
      expect($el.attr('checkedby')).toBe('me');
      expect($el.removeAttr('data-checked checkedby').attr()).toEqual({});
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
      expect($(undefined).prop('checked', true)).toHaveLength(0);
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

    it('(map, val) : should throw with wrong combination of arguments', () => {
      expect(() => checkbox.prop({ id: 'check' } as never, () => '')).toThrow(
        'Bad combination of arguments.',
      );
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

    it.each([
      ['<a href="http://example.org">', 'href', 'http://example.org/'],
      ['<a href="//example.org">', 'href', 'http://example.org/'],
      ['<a href="/a">', 'href', 'http://example.com/a'],
      ['<a href="a">', 'href', 'http://example.com/page/a'],
      ['<a>', 'href', undefined],
      ['<img src="a">', 'src', 'http://example.com/page/a'],
      ['<iframe src="a">', 'src', 'http://example.com/page/a'],
      ['<audio src="a">', 'src', 'http://example.com/page/a'],
      ['<source src="a">', 'src', 'http://example.com/page/a'],
    ])('should resolve the link of %s with `baseURI`', (html, name, url) => {
      const $ = load(html, { baseURI: 'http://example.com/page/1' });

      expect($('body').children().prop(name)).toBe(url);
      expect($(undefined).prop(name)).toBeUndefined();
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

    it('("outerHTML") : should support root nodes', () => {
      const $ = load('<div></div>');
      expect($.root().prop('outerHTML')).toBe(
        '<html><head></head><body><div></div></body></html>',
      );
    });

    it.each([
      ['outerHTML', '<div>a<style>b</style><script>c</script></div>'],
      ['innerHTML', 'a<style>b</style><script>c</script>'],
      ['textContent', 'abc'],
      // Leaves out style and script tags
      ['innerText', 'a'],
    ])('("%s") : should render properly', (name, expected) => {
      const $div = $(
        '<div>a<style>b</style><script>c</script></div><div>d</div>',
      );

      expect($div.prop(name)).toBe(expected);
      expect($(undefined).prop(name)).toBeUndefined();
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
      expect($('.cailler').data('lol')).toBeUndefined();
      expect($('.free').data()).toBeUndefined();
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

    it('(key, value) : should set data for all elements in the selection', () => {
      const $li = $('li');

      expect($li.data('foo', 'bar')).toBe($li);
      expect($li.map((_, el) => $(el).data('foo')).get()).toStrictEqual([
        'bar',
        'bar',
        'bar',
      ]);
      expect($li.data(4 as never, 'ignored')).toBe($li);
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
      $('.linth').data({ id: 'Cailler', top: 'Frigor' });

      expect($('.linth').data()).toStrictEqual({
        highlight: 'Lindor',
        origin: 'swiss',
        id: 'Cailler',
        top: 'Frigor',
      });
    });

    it.each([
      ['true', true],
      ['23', 23],
      // Scientific notation does not survive a round trip
      ['1E10', '1E10'],
      ['null', null],
      ['{ "a": 45 }', { a: 45 }],
      ['[1, 2, 3]', [1, 2, 3]],
      // Malformed JSON
      ['{{templatevar}}', '{{templatevar}}'],
    ])('(key) : should read the markup value %s as %j', (value, expected) => {
      const $el = cheerio(`<div data-value='${value}'>`);

      expect($el.data('value')).toStrictEqual(expected);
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
  });

  describe('.val', () => {
    let $: CheerioAPI;

    beforeEach(() => {
      $ = load(inputs);
    });

    it.each([
      ['<div>', undefined],
      ['.nasty', undefined],
      ['#btn-value', 'button'],
      ['#btn-valueless', undefined],
      ['input[type="text"]', 'input_text'],
      ['input[name="checkbox_on"]', 'on'],
      ['input[name="checkbox_off"]', 'off'],
      ['input[name="checkbox_valueless"]', 'on'],
      ['input[type="radio"]', 'off'],
      ['input[name="radio_valueless"]', 'on'],
      ['select#one', 'option_selected'],
      ['select#one option', 'option_not_selected'],
      // Without a `value`, the text of the option counts
      ['select#one-valueless', 'Option selected'],
      ['select#one-html-entity', 'Option <selected>'],
      ['select#one-nested', 'Option selected'],
      ['select#multi', ['2', '3']],
      ['select#multi-valueless', ['2', '3']],
      [
        '<select multiple><option value="a" selected>A</option><option selected>B</option></select>',
        ['a', 'B'],
      ],
      // Only the first control is read
      ['<textarea>first</textarea><textarea>second</textarea>', 'first'],
      [
        '<select multiple><option selected>first</option></select><select multiple><option selected>second</option></select>',
        ['first'],
      ],
    ])('() : should get the value of %s', (control, expected) => {
      expect($(control).val()).toStrictEqual(expected);
    });

    it.each([
      ['input[type="text"]', 'test'],
      ['input[name="radio"]', 'off'],
      ['input[name="radio[brackets]"]', 'off'],
      ['select#one', 'option_not_selected'],
      ['select#one option', 'option_changed'],
      ['select#multi', ['1', '3', '4']],
      [
        '<select><option>first</option><option>second</option></select>',
        'second',
      ],
      // Characters with a meaning in a selector
      [
        '<select><option>a</option><option value="a&quot;b">b</option></select>',
        'a"b',
      ],
      [
        String.raw`<select><option>a</option><option value="a\b">b</option></select>`,
        String.raw`a\b`,
      ],
    ])('(value) : should set the value of %s', (control, value) => {
      expect($(control).val(value).val()).toStrictEqual(value);
    });

    it('(values): on a select without `multiple` should change nothing', () => {
      const $select = $('select#one').val(['option_not_selected']);
      expect($select.val()).toBe('option_selected');
    });

    it('(value): on empty set should get `this`', () => {
      const $empty = $([]);
      expect($empty.val('test')).toBe($empty);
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
    it('(function): should call the function for each input with its index and current value', () => {
      const $inputs = load(
        '<input value=" a "><input value="b"><input type="checkbox">',
      )('input');
      const seen: unknown[] = [];

      const result = $inputs.val(function (index, value) {
        seen.push([index, value, this]);
        return index === 1 ? undefined : `${index}:${String(value).trim()}`;
      });

      expect(result).toBe($inputs);
      expect(seen).toStrictEqual([
        [0, ' a ', $inputs[0]],
        [1, 'b', $inputs[1]],
        [2, 'on', $inputs[2]],
      ]);
      // Returning `undefined` sets an empty value, as in jQuery.
      expect($inputs.eq(0).val()).toBe('0:a');
      expect($inputs.eq(1).val()).toBe('');
      expect($inputs.eq(2).val()).toBe('2:on');
    });
    it('(function): should set select and multiple select values from the return value', () => {
      const $selects = load(
        '<select><option value="a" selected>a</option><option value="b">b</option></select>' +
          '<select multiple><option value="1" selected>1</option><option value="2">2</option></select>',
      )('select');
      const seen: unknown[] = [];

      $selects.val((index, value) => {
        seen.push([index, value]);
        return index === 0 ? 'b' : ['2'];
      });

      expect(seen).toStrictEqual([
        [0, 'a'],
        [1, ['1']],
      ]);
      expect($selects.eq(0).val()).toBe('b');
      expect($selects.eq(1).val()).toStrictEqual(['2']);
    });
    it('(function): should apply to each control type in a mixed selection', () => {
      const $controls = load(
        '<input value="old"><textarea>old</textarea>' +
          '<select><option value="old" selected>old</option><option value="new">new</option></select>',
      )('input, textarea, select');

      $controls.val((index, value) =>
        value === 'old' ? 'new' : `unexpected:${index}`,
      );

      expect(
        $controls.toArray().map((element) => $(element).val()),
      ).toStrictEqual(['new', 'new', 'new']);
      expect($controls.eq(1).attr('value')).toBeUndefined();
      expect($controls.eq(2).attr('value')).toBeUndefined();
    });
    it('(function): should skip non-element nodes and not call the function on an empty set', () => {
      const $contents = load('<div>text<input value="old"></div>')(
        'div',
      ).contents();
      const seen: number[] = [];

      expect(
        $contents.val((index) => {
          seen.push(index);
          return 'new';
        }),
      ).toBe($contents);
      expect(seen).toStrictEqual([1]);
      expect($contents.eq(1).val()).toBe('new');

      const $empty = $([]);
      expect(
        $empty.val(() => {
          throw new Error('should not be called');
        }),
      ).toBe($empty);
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
      const $body = $text($text('body')[0].children).attr('class', 'test');
      expect($body.last().attr('class')).toBe('test');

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
      const calls: unknown[] = [];
      const toAdd = ['main', 'apple red', '', undefined];

      $fruits.addClass(function (...args) {
        calls.push([this, ...args]);
        return toAdd[args[0]];
      });

      expect(calls).toStrictEqual([
        [$fruits[0], 0, ''],
        [$fruits[1], 1, 'apple'],
        [$fruits[2], 2, 'orange'],
        [$fruits[3], 3, 'pear'],
      ]);
      expect($fruits.map((_, el) => $(el).attr('class')).get()).toStrictEqual([
        'main',
        'apple red',
        'orange',
        'pear',
      ]);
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

    it('(single class) : should remove a single class from the elements', () => {
      const $li = $('li').removeClass('orange');
      expect($li.eq(0).attr('class')).toBe('apple');
      expect($li.eq(1).attr('class')).toBe('');
      expect($li.eq(2).attr('class')).toBe('pear');
    });

    it('(class) : should skip text nodes', () => {
      const $nodes = $(mixedText).addClass('x y').removeClass('x');
      expect($nodes.last().attr('class')).toBe('y');
    });

    it('(class class class) : should remove multiple classes from the element', () => {
      $('.apple').addClass('fruit red tasty').removeClass('apple red tasty');
      expect($('.fruit').attr('class')).toBe('fruit');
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
      const calls: unknown[] = [];
      const toRemove = ['apple red', '', undefined];

      $fruits.removeClass(function (...args) {
        calls.push([this, ...args]);
        return toRemove[args[0]];
      });

      expect(calls).toStrictEqual([
        [$fruits[0], 0, 'apple'],
        [$fruits[1], 1, 'orange'],
        [$fruits[2], 2, 'pear'],
      ]);
      expect($fruits.map((_, el) => $(el).attr('class')).get()).toStrictEqual([
        '',
        'orange',
        'pear',
      ]);
    });

    it('(fn) : should no op elements without attributes', () => {
      const $div = $('<div>').removeClass(() => 'tasty');
      expect($div.prop('outerHTML')).toBe('<div></div>');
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

    it.each([
      { state: undefined, expected: 'fruit red' },
      { state: true, expected: 'apple fruit red' },
      { state: false, expected: 'fruit' },
    ])(
      '(class class, $state) : should leave the classes "$expected"',
      ({ state, expected }) => {
        $('.apple').addClass('fruit').toggleClass('apple red', state);
        expect($('.fruit').attr('class')).toBe(expected);
      },
    );

    it('(class) : should skip text nodes', () => {
      expect($.html($(mixedText).toggleClass('x'))).toBe(
        '<a class="x">1</a>TEXT<b class="x">2</b>',
      );
    });

    it('(class true) : should add only one instance of class', () => {
      $('.apple').toggleClass('tasty', true);
      $('.apple').toggleClass('tasty', true);
      expect($('.apple').attr('class')).toMatch(/tasty/gu);
    });

    it('(fn) : should toggle classes returned from the function', () => {
      const $fruits = $('li, ul');

      $fruits.toggleClass(function (i, className, state) {
        return `${$(this).prop('tagName')} ${i} ${className} ${state}`;
      }, true);

      expect($fruits.map((_, el) => $(el).attr('class')).get()).toStrictEqual([
        'UL 0 true',
        'apple LI 1 true',
        'orange LI 2 true',
        'pear LI 3 true',
      ]);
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
