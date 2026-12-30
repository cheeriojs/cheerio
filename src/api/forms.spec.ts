import { beforeEach, describe, expect, it } from 'vitest';

import { cheerio, forms } from '../__fixtures__/fixtures.js';
import type { CheerioAPI } from '../index.js';

describe('$(...)', () => {
  let $: CheerioAPI;

  beforeEach(() => {
    $ = cheerio.load(forms);
  });

  describe('.serializeArray', () => {
    it('() : should leave template contents out of form controls', () => {
      const html = `
        <form id="owner"><input name="live" value="1">
          <template><input name="draft" value="2"></template>
        </form>
      `;
      const live = [{ name: 'live', value: '1' }];
      $ = cheerio.load(html);

      expect($('#owner').serializeArray()).toStrictEqual(live);

      // In a fragment, the form's parent is not an element.
      $ = cheerio.load(html, null, false);

      expect($('#owner').serializeArray()).toStrictEqual(live);
    });

    it('() : should leave out controls that name another form', () => {
      $ = cheerio.load(`
        <input form="owner" name="before" value="1">
        <form id="owner">
          <input name="inside" value="2">
          <input form="second" name="reassigned" value="3">
          <input form="owner" name="named" value="4">
        </form>
        <textarea form="owner" name="after">5</textarea>
        <form id="second"></form>
      `);

      // Controls outside the selected form are not looked up.
      expect($('#owner').serializeArray()).toStrictEqual([
        { name: 'inside', value: '2' },
        { name: 'named', value: '4' },
      ]);
      expect($('#second').serializeArray()).toStrictEqual([]);
    });

    it('() : should not fall back to ancestry for unmatched form attributes', () => {
      $ = cheerio.load(`
        <div id="not-a-form"></div>
        <form id="owner">
          <input form="" name="empty" value="1">
          <input form="missing" name="missing" value="2">
          <input form="not-a-form" name="nonform" value="3">
          <input form="OWNER" name="case" value="4">
          <input name="own" value="5">
        </form>
      `);

      expect($('#owner').serializeArray()).toStrictEqual([
        { name: 'own', value: '5' },
      ]);
    });

    it('() : should keep XML form serialization limited to descendants', () => {
      $ = cheerio.load(
        '<root><form id="owner"><input form="missing" name="inside" value="1"/></form><input form="owner" name="outside" value="2"/></root>',
        { xmlMode: true },
      );

      expect($('form').serializeArray()).toStrictEqual([
        { name: 'inside', value: '1' },
      ]);
    });

    it('() : should not let forms outside the HTML namespace own controls', () => {
      $ = cheerio.load('<form id="owner"><svg><form></form></svg></form>');
      $('svg form').append('<input name="inside" value="1">');
      const inside = [{ name: 'inside', value: '1' }];

      expect($('#owner').serializeArray()).toStrictEqual(inside);
      expect($('svg form').serializeArray()).toStrictEqual([]);
    });

    it('() : should find the nearest form after moving controls', () => {
      $ = cheerio.load(
        '<form id="outer"></form><form id="inner"><input name="nested" value="1"><input form="outer" name="named" value="2"></form><form id="deep"><input name="deep" value="4"></form>',
      );
      $('#inner').prepend($('#deep'));
      $('#outer').append($('#inner'), '<input name="after" value="3">');

      expect($('#outer').serializeArray()).toStrictEqual([
        { name: 'named', value: '2' },
        { name: 'after', value: '3' },
      ]);
      expect($('#inner').serializeArray()).toStrictEqual([
        { name: 'nested', value: '1' },
      ]);
    });

    it('() : should get form controls', () => {
      expect($('form#simple').serializeArray()).toStrictEqual([
        {
          name: 'fruit',
          value: 'Apple',
        },
      ]);
    });

    it('() : should get nested form controls', () => {
      expect($('form#nested').serializeArray()).toHaveLength(2);
      const data = $('form#nested').serializeArray();
      data.sort((a, b) => a.value.localeCompare(b.value));
      expect(data).toStrictEqual([
        {
          name: 'fruit',
          value: 'Apple',
        },
        {
          name: 'vegetable',
          value: 'Carrot',
        },
      ]);
    });

    it('() : should not get disabled form controls', () => {
      expect($('form#disabled').serializeArray()).toStrictEqual([]);
    });

    it('() : should not get controls disabled by a fieldset', () => {
      const $ = cheerio.load(`<form>
        <fieldset disabled>
          <legend><input name="first-legend" value="1"></legend>
          <legend><input name="second-legend" value="2"></legend>
          <input name="child" value="3">
          <fieldset><textarea name="nested">4</textarea></fieldset>
        </fieldset>
        <fieldset><input name="enabled" value="5"></fieldset>
      </form>`);
      const expected = [
        { name: 'first-legend', value: '1' },
        { name: 'enabled', value: '5' },
      ];
      expect($('form').serializeArray()).toStrictEqual(expected);
      expect($('input, textarea').serializeArray()).toStrictEqual(expected);
      expect($('form').serialize()).toBe('first-legend=1&enabled=5');
    });

    it('() : should only exempt an HTML legend from a disabled fieldset', () => {
      const $ = cheerio.load(`<form><fieldset disabled>
        <legend><input name="html" value="1"></legend>
        <svg><legend><foreignObject><input name="svg" value="2"></foreignObject></legend></svg>
      </fieldset></form>`);
      const $svgLegend = $('svg > legend');
      expect($svgLegend).toHaveLength(1);
      $('fieldset').prepend($svgLegend);
      expect($('form').serializeArray()).toStrictEqual([
        { name: 'html', value: '1' },
      ]);
    });

    it('() : should get controls in a disabled fieldset in XML', () => {
      const $ = cheerio.load(
        '<form><fieldset disabled=""><input name="a" value="1"/></fieldset></form>',
        { xml: true },
      );
      expect($('form').serializeArray()).toStrictEqual([
        { name: 'a', value: '1' },
      ]);
    });

    it('() : should not get form controls with the wrong type', () => {
      expect($('form#submit').serializeArray()).toStrictEqual([
        {
          name: 'fruit',
          value: 'Apple',
        },
      ]);
    });

    it('() : should get selected options', () => {
      expect($('form#select').serializeArray()).toStrictEqual([
        {
          name: 'fruit',
          value: 'Orange',
        },
      ]);
    });

    it('() : should not get unnamed form controls', () => {
      expect($('form#unnamed').serializeArray()).toStrictEqual([
        {
          name: 'fruit',
          value: 'Apple',
        },
      ]);
    });

    it('() : should get multiple selected options', () => {
      expect($('form#multiple').serializeArray()).toHaveLength(2);
      const data = $('form#multiple').serializeArray();
      data.sort((a, b) => a.value.localeCompare(b.value));
      expect(data).toStrictEqual([
        {
          name: 'fruit',
          value: 'Apple',
        },
        {
          name: 'fruit',
          value: 'Orange',
        },
      ]);
    });

    it('() : should get individually selected elements', () => {
      const data = $('form#nested input').serializeArray();
      data.sort((a, b) => a.value.localeCompare(b.value));
      expect(data).toStrictEqual([
        {
          name: 'fruit',
          value: 'Apple',
        },
        {
          name: 'vegetable',
          value: 'Carrot',
        },
      ]);
    });

    it('() : should standardize line breaks', () => {
      expect($('form#textarea').serializeArray()).toStrictEqual([
        {
          name: 'fruits',
          value: 'Apple\r\nOrange',
        },
      ]);
    });

    it('() : should standardize lone carriage returns in textarea values', () => {
      const form = $('<form><textarea name="notes"></textarea></form>');
      form.find('textarea').val('one\rtwo\r\nthree\nfour');

      expect(form.serializeArray()).toStrictEqual([
        { name: 'notes', value: 'one\r\ntwo\r\nthree\r\nfour' },
      ]);
      expect(form.serialize()).toBe('notes=one%0D%0Atwo%0D%0Athree%0D%0Afour');
      expect(form.find('textarea').val()).toBe('one\rtwo\r\nthree\nfour');
    });

    it('() : should standardize lone carriage returns in other values', () => {
      const form = $(
        '<form><input type="hidden" name="h"><select name="s" multiple><option selected></option></select></form>',
      );
      form.find('input').val('a\r\rb');
      form.find('option').val('c\rd');

      expect(form.serializeArray()).toStrictEqual([
        { name: 'h', value: 'a\r\n\r\nb' },
        { name: 's', value: 'c\r\nd' },
      ]);
    });

    it("() : shouldn't serialize the empty string", () => {
      expect($('<input value=pineapple>').serializeArray()).toStrictEqual([]);
      expect(
        $('<input name="" value=pineapple>').serializeArray(),
      ).toStrictEqual([]);
      expect(
        $('<input name="fruit" value=pineapple>').serializeArray(),
      ).toStrictEqual([
        {
          name: 'fruit',
          value: 'pineapple',
        },
      ]);
    });

    it('() : should serialize inputs without value attributes', () => {
      expect($('<input name="fruit">').serializeArray()).toStrictEqual([
        {
          name: 'fruit',
          value: '',
        },
      ]);
    });
  });

  describe('.serialize', () => {
    it('() : should get form controls', () => {
      expect($('form#simple').serialize()).toBe('fruit=Apple');
    });

    it('() : should get nested form controls', () => {
      expect($('form#nested').serialize()).toBe('fruit=Apple&vegetable=Carrot');
    });

    it('() : should not get disabled form controls', () => {
      expect($('form#disabled').serialize()).toBe('');
    });

    it('() : should get multiple selected options', () => {
      expect($('form#multiple').serialize()).toBe('fruit=Apple&fruit=Orange');
    });

    it("() : should encode spaces as +'s", () => {
      expect($('form#spaces').serialize()).toBe('fruit=Blood+orange');
    });
  });
});
