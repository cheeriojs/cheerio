import { describe, expect, it } from 'vitest';

import { cheerio, eleven, food } from './__fixtures__/fixtures.js';
import { load as loadSlim } from './slim.js';

describe('cheerio', () => {
  describe('.html', () => {
    it('() : should return innerHTML; $.html(obj) should return outerHTML', () => {
      const $div = cheerio(
        'div',
        '<div><span>foo</span><span>bar</span></div>',
      );
      const span = $div.children()[1];
      expect(cheerio(span).html()).toBe('bar');
      expect(cheerio.html(span)).toBe('<span>bar</span>');
    });

    it('(<root>) : does not render the root element', () => {
      const $ = cheerio.load('');
      expect(cheerio.html($.root())).toBe(
        '<html><head></head><body></body></html>',
      );
    });

    it('(<elem>, <root>, <elem>) : does not render the root element', () => {
      const $ = cheerio.load('<div>a div</div><span>a span</span>');
      const $collection = $('div').add($.root()).add('span');
      const expected =
        '<html><head></head><body><div>a div</div><span>a span</span></body></html><div>a div</div><span>a span</span>';
      expect(cheerio.html($collection)).toBe(expected);
    });

    it('(<opts>) : keeps using the instance parser when serializing', () => {
      // An htmlparser2-backed instance, rendered as HTML rather than XML.
      const $ = cheerio.load('<style>a < b && c > d</style><p>x<br>y</p>', {
        xmlMode: true,
      });

      expect($.html(undefined, { xmlMode: false })).toBe(
        '<style>a < b && c > d</style><p>x<br>y</p>',
      );
    });

    it('(<cheerio>, <opts>) : applies options to a Cheerio selection', () => {
      const $ = cheerio.load('<p>x<br>y</p>', null, false);
      const $p = $('p');

      expect($.html($p, { xml: true })).toBe('<p>x<br/>y</p>');
      expect($p.toString()).toBe('<p>x<br>y</p>');
    });

    it('(<cheerio>, <opts>) : keeps the options of a selection from another document', () => {
      const $ = cheerio.load('<p>x</p>', null, false);
      const $other = cheerio.load(
        '<p>&amp;<br></p>',
        { xml: { decodeEntities: false } },
        false,
      );
      const $p = $other('p');
      const { options } = $p;

      expect($.html($p, { xml: { selfClosingTags: false } })).toBe(
        '<p>&amp;<br></br></p>',
      );
      expect($.xml($p)).toBe('<p>&amp;<br/></p>');
      expect($p.options).toBe(options);
      expect($p.find('br')).toHaveLength(1);

      // The other way around, the options of `$other` don't apply.
      expect($other.html($('<p>&amp;</p>'), { xml: true })).toBe(
        '<p>&amp;</p>',
      );
    });

    it('(<cheerio>, <opts>) : keeps the renderer of a slim selection', () => {
      const $p = loadSlim('<p>a<br>b</p>', null, false)('p');

      expect(cheerio.html($p, {})).toBe('<p>a<br>b</p>');
      expect(cheerio.xml($p)).toBe('<p>a<br/>b</p>');
    });

    it.each([{ xml: true }, { xmlMode: true }])(
      '(<cheerio>, <opts>) : renders a selection like its node after loading with %o',
      (loadOptions) => {
        const $ = cheerio.load('<p>x<br>y</p>', loadOptions, false);
        const $p = $('p');

        expect($.html($p, { xmlMode: false })).toBe('<p>x<br>y</p>');
        expect($.html($p[0], { xmlMode: false })).toBe('<p>x<br>y</p>');
      },
    );

    it.each([{ xmlMode: false }, { xml: false }])(
      '(%o) : renders a document loaded with `xml: true` as HTML',
      (options) => {
        const $ = cheerio.load('<style>a < b && c > d</style><p>x<br>y</p>', {
          xml: true,
        });
        const expected = '<style>a < b && c > d</style><p>x<br>y</p>';

        expect($.html(options)).toBe(expected);
        expect($.html($('style, p'), options)).toBe(expected);
        expect($.html()).toBe(
          '<style>a &lt; b &amp;&amp; c &gt; d</style><p>x<br>y</br></p>',
        );

        const $raw = cheerio.load('<p>a &copy; b<br>c</p>', {
          xml: { decodeEntities: false },
        });
        expect($raw.html(options)).toBe('<p>a &copy; b<br>c</p>');
      },
    );

    it('() : does not crash with `null` as `this` value', () => {
      const { html } = cheerio;
      expect(html.call(null as never)).toBe('');
      expect(html.call(null as never, '#nothing')).toBe('');
    });
  });

  describe('.xml', () => {
    it('(<cheerio>) : renders a Cheerio selection as XML', () => {
      const $ = cheerio.load('<div><br></div>', null, false);
      const $div = $('div');

      expect($.xml($div)).toBe('<div><br/></div>');
      expect($div.toString()).toBe('<div><br></div>');
    });

    it('(<cheerio>) : renders as XML after loading with `xml: { xmlMode: false }`', () => {
      const $ = cheerio.load(
        '<p>x<br>y &copy;</p>',
        { xml: { xmlMode: false, decodeEntities: false } },
        false,
      );

      expect($.xml()).toBe('<p>x<br/>y &copy;</p>');
      expect($.xml($('p'))).toBe('<p>x<br/>y &copy;</p>');
    });

    it('() : does not crash with `null` as `this` value', () => {
      const { xml } = cheerio;
      expect(xml.call(null as never)).toBe('');
    });
  });

  describe('.text', () => {
    it('should return all text but comments', () => {
      const $ = cheerio.load(
        '<a>1<b>2<!-- 3 --></b>4</a><script>5</script><style>6</style>',
      );
      expect($.text()).toBe('12456');
      expect(cheerio.text($('a'))).toBe('124');
    });

    it('() : does not crash with `null` as `this` value', () => {
      const { text } = cheerio;
      expect(text.call(null as never)).toBe('');
    });
  });

  describe('.parseHTML', () => {
    const $ = cheerio.load('');

    it('() : returns null', () => {
      expect($.parseHTML()).toBeNull();
      expect($.parseHTML(null)).toBeNull();
      expect($.parseHTML('')).toBeNull();
    });

    it('(html) : returns an array of nodes', () => {
      const nodes = $.parseHTML('\t<div></div>text');

      expect(nodes).toBeInstanceOf(Array);
      expect(nodes).toMatchObject([
        { data: '\t' },
        { tagName: 'div' },
        { data: 'text' },
      ]);
    });

    it('(html, keepScripts) : preserves scripts only when requested', () => {
      const html = '<script></script><div></div>';

      expect($.parseHTML(html)).toMatchObject([{ tagName: 'div' }]);
      expect($.parseHTML(html, true)).toMatchObject([
        { tagName: 'script' },
        { tagName: 'div' },
      ]);
    });

    it('(text) : should return an array that is not effected by DOM manipulation methods', () => {
      const $div = cheerio.load('<div>');
      const elems = $div.parseHTML('<b></b><i></i>');

      $div('div').append(elems);

      expect(elems).toHaveLength(2);
    });

    it('(html, context, keepScripts) : should ignore context argument', () => {
      const html = '<script>foo</script><a>';

      expect($.parseHTML(html, { foo: 123 })).toHaveLength(1);
      expect($.parseHTML(html, { foo: 123 }, true)).toHaveLength(2);
    });
  });

  describe('.merge', () => {
    const $ = cheerio.load('');

    it('should be a function', () => {
      expect($.merge).toBeTypeOf('function');
    });

    it('(arraylike, arraylike) : should modify the first array, but not the second', () => {
      const arr1 = [1, 2, 3];
      const arr2 = [4, 5, 6];

      const ret = $.merge(arr1, arr2);
      expect(ret).toBeTypeOf('object');
      expect(Array.isArray(ret)).toBe(true);
      expect(ret).toBe(arr1);
      expect(arr1).toHaveLength(6);
      expect(arr2).toHaveLength(3);
    });

    it('(arraylike, arraylike) : should handle objects that arent arrays, but are arraylike', () => {
      const arr1: ArrayLike<string> = { length: 1, 0: 'a' };

      $.merge(arr1, { length: 2, 0: 'b', 1: 'c' });
      expect(arr1).toStrictEqual({ length: 3, 0: 'a', 1: 'b', 2: 'c' });
    });

    it('(?, ?) : should no-op on invalid inputs', () => {
      expect($.merge([4], 3 as never)).toBeUndefined();
      expect($.merge([], {} as never)).toBeUndefined();
      expect($.merge({} as never, [])).toBeUndefined();
      expect($.merge({ length: '7' } as never, [])).toBeUndefined();
      expect($.merge({ length: -1 }, [])).toBeUndefined();

      const sparse = { length: 3, 0: 'a', 1: 'b', 3: 'd' };
      expect($.merge(sparse, [])).toBeUndefined();
      expect($.merge([], sparse)).toBeUndefined();
      expect(sparse).toStrictEqual({ length: 3, 0: 'a', 1: 'b', 3: 'd' });
    });
  });

  describe('.contains', () => {
    it.each([
      ['#food', '#fruits', true],
      ['#food', '.apple', true],
      ['#fruits', '#fruits', false],
      ['#fruits', '#vegetables', false],
      ['#vegetables', '.apple', false],
    ])('(%s, %s) : should return %s', (container, contained, expected) => {
      const $ = cheerio.load(food);
      expect($.contains($(container)[0], $(contained)[0])).toBe(expected);
    });
  });

  describe('.root', () => {
    it('() : should return a cheerio-wrapped root object', () => {
      const $ = cheerio.load('<html><head></head><body>foo</body></html>');
      $.root().append('<div id="test"></div>');
      expect($.html()).toBe(
        '<html><head></head><body>foo</body></html><div id="test"></div>',
      );
    });
  });

  describe('.extract', () => {
    it('() : should extract values for selectors', () => {
      const $ = cheerio.load(eleven);

      expect(
        $.extract({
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
  });
});
