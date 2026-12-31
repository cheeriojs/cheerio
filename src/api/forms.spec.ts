import type { AnyNode } from 'domhandler';
import { beforeEach, describe, expect, it } from 'vitest';

import { cheerio, forms } from '../__fixtures__/fixtures.js';
import type { Cheerio } from '../cheerio.js';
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

    it('() : should include external controls and exclude controls naming another form', () => {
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

      expect($('#owner').serializeArray()).toStrictEqual([
        { name: 'before', value: '1' },
        { name: 'inside', value: '2' },
        { name: 'named', value: '4' },
        { name: 'after', value: '5' },
      ]);
      expect($('#second').serializeArray()).toStrictEqual([
        { name: 'reassigned', value: '3' },
      ]);
    });

    it('() : should preserve document order for external controls and nested forms', () => {
      $ = cheerio.load(`
        <select form="outer" name="before"><option value="1" selected>1</option></select>
        <form id="outer">
          <input name="own" value="2">
        </form>
        <textarea form="outer" name="after">3</textarea>
      `);
      const $nested = cheerio.load(
        '<input name="nested" value="n"><input form="outer" name="fromNested" value="fn">',
        null,
        false,
      );
      $('#outer').append(
        $('<form id="inner"></form>').append($nested.root().children()),
      );

      expect($('#outer').serializeArray()).toStrictEqual([
        { name: 'before', value: '1' },
        { name: 'own', value: '2' },
        { name: 'fromNested', value: 'fn' },
        { name: 'after', value: '3' },
      ]);
      expect($('#inner').serializeArray()).toStrictEqual([
        { name: 'nested', value: 'n' },
      ]);
    });

    it('() : should resolve duplicate IDs to the first element in document order', () => {
      $ = cheerio.load(`
        <div id="dup"></div>
        <form id="dup">
          <input name="inside" value="1">
          <input form="dup" name="attrInside" value="2">
        </form>
        <input form="dup" name="outside" value="3">
      `);

      expect($('form#dup').serializeArray()).toStrictEqual([
        { name: 'inside', value: '1' },
      ]);

      $ = cheerio.load(`
        <form id="dup"><input name="first" value="1"></form>
        <form id="dup"><input name="second" value="2"></form>
        <input form="dup" name="outside" value="3">
      `);

      const $forms = $('form#dup');
      expect($forms.eq(0).serializeArray()).toStrictEqual([
        { name: 'first', value: '1' },
        { name: 'outside', value: '3' },
      ]);
      expect($forms.eq(1).serializeArray()).toStrictEqual([
        { name: 'second', value: '2' },
      ]);
    });

    it('() : should include external controls in fragment mode while ignoring templates', () => {
      const html = `
        <input form="owner" name="before" value="1">
        <template><input form="owner" name="tpl" value="2"></template>
        <form id="owner"><input name="own" value="3"></form>
      `;

      $ = cheerio.load(html);
      expect($('#owner').serializeArray()).toStrictEqual([
        { name: 'before', value: '1' },
        { name: 'own', value: '3' },
      ]);

      $ = cheerio.load(html, null, false);
      expect($('#owner').serializeArray()).toStrictEqual([
        { name: 'before', value: '1' },
        { name: 'own', value: '3' },
      ]);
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
        <input form="" name="outerEmpty" value="6">
        <input form="OWNER" name="outerCase" value="7">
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
      $ = cheerio.load(
        '<form id="owner"><svg><form id="svgform"></form></svg></form><input form="svgform" name="outside" value="2">',
      );
      $('svg form').append('<input name="inside" value="1">');
      const inside = [{ name: 'inside', value: '1' }];

      expect($('#owner').serializeArray()).toStrictEqual(inside);
      expect($('svg form').serializeArray()).toStrictEqual([]);
    });

    it('() : should ignore explicit form IDs when the root is detached', () => {
      $ = cheerio.load(
        '<div><form id="f"><input name="own" value="1"><input form="other" name="attr" value="2"></form><input form="f" name="outside" value="3"></div>',
      );
      const $detached = $('div').remove();

      expect($detached.find('form').serializeArray()).toStrictEqual([
        { name: 'own', value: '1' },
        { name: 'attr', value: '2' },
      ]);
    });

    it('() : should treat template content fragments as disconnected for form ownership', () => {
      $ = cheerio.load(
        '<template><input form="f" name="external" value="1"><form id="f"><input form="missing" name="inner" value="2"></form></template>',
      );

      expect(
        $('template').contents().find('form').serializeArray(),
      ).toStrictEqual([{ name: 'inner', value: '2' }]);
      expect(
        $('template').contents().contents().filter('form').serializeArray(),
      ).toStrictEqual([{ name: 'inner', value: '2' }]);
    });

    it('() : should keep explicit form ownership when inserting a loaded root into a tree', () => {
      $ = cheerio.load('<main></main>');
      const fragment = cheerio.load(
        '<input form="f" name="external" value="1"><form id="f"><input form="missing" name="inner" value="2"></form>',
      );
      $('main').append(fragment.root());

      expect(fragment('form').serializeArray()).toStrictEqual([
        { name: 'external', value: '1' },
      ]);
      expect($('form').serializeArray()).toStrictEqual([
        { name: 'external', value: '1' },
      ]);

      $('main').remove();
      expect(fragment('form').serializeArray()).toStrictEqual([
        { name: 'inner', value: '2' },
      ]);
    });

    it('() : should traverse nested inserted documents iteratively in document order', () => {
      $ = cheerio.load(
        '<form id="f"><input name="before" value="1"></form><div id="mount"></div><input form="f" name="after" value="4">',
      );
      let cursor: Cheerio<AnyNode> = $('#mount');
      for (let i = 0; i < 6000; i++) {
        const layer = cheerio.load('', null, false);
        cursor.append(layer.root());
        cursor = layer.root();
      }
      const leaf = cheerio.load(
        '<input form="f" name="nested" value="2"><input form="f" name="second" value="3">',
        null,
        false,
      );
      cursor.append(leaf.root());

      expect($('#f').serializeArray()).toStrictEqual([
        { name: 'before', value: '1' },
        { name: 'nested', value: '2' },
        { name: 'second', value: '3' },
        { name: 'after', value: '4' },
      ]);
    });

    it('() : should serialize multiple selected forms with external controls and duplicate IDs', () => {
      $ = cheerio.load(`
        <input form="first" name="before" value="1">
        <form id="first"><input name="f1" value="2"></form>
        <form id="second"><input name="f2" value="3"></form>
        <form id="first"><input name="dup" value="4"></form>
        <form><input name="anon" value="5"></form>
        <input form="first" name="after" value="6">
      `);

      expect($('form').serializeArray()).toStrictEqual([
        { name: 'before', value: '1' },
        { name: 'f1', value: '2' },
        { name: 'after', value: '6' },
        { name: 'f2', value: '3' },
        { name: 'dup', value: '4' },
        { name: 'anon', value: '5' },
      ]);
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

    it('() : should exclude disabled options and disabled optgroup options in selects', () => {
      const $multiForm = cheerio.load(
        '<form><select name="choice" multiple>' +
          '<option selected disabled value="a">a</option>' +
          '<optgroup disabled><option selected value="b">b</option></optgroup>' +
          '<option selected value="c">c</option>' +
          '</select></form>',
      )('form');
      expect($multiForm.serializeArray()).toStrictEqual([
        { name: 'choice', value: 'c' },
      ]);

      const $singleDisabled = cheerio.load(
        '<form><select name="choice">' +
          '<option selected disabled value="a">a</option>' +
          '</select></form>',
      )('form');
      expect($singleDisabled.serializeArray()).toStrictEqual([]);

      const $singleDisabledGroup = cheerio.load(
        '<form><select name="choice">' +
          '<optgroup disabled><option selected value="b">b</option></optgroup>' +
          '<option value="c">c</option>' +
          '</select></form>',
      )('form');
      expect($singleDisabledGroup.serializeArray()).toStrictEqual([]);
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

    it('() : should exclude disabled options and disabled optgroup options in selects', () => {
      const $multiForm = cheerio.load(
        '<form><select name="choice" multiple>' +
          '<option selected disabled value="a">a</option>' +
          '<optgroup disabled><option selected value="b">b</option></optgroup>' +
          '<option selected value="c">c</option>' +
          '</select></form>',
      )('form');
      expect($multiForm.serialize()).toBe('choice=c');

      const $singleDisabledGroup = cheerio.load(
        '<form><select name="choice">' +
          '<optgroup disabled><option selected value="b">b</option></optgroup>' +
          '<option value="c">c</option>' +
          '</select></form>',
      )('form');
      expect($singleDisabledGroup.serialize()).toBe('');
    });
  });
});
