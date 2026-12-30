import { describe, expect, it } from 'vitest';

import { load } from '../index.js';
import * as slim from '../slim.js';

describe('.serializeArray() form owners', () => {
  it('should leave out template contents in slim', () => {
    const $ = slim.load(
      '<form id="owner"><input name="own" value="1"><template><input name="inner" value="2"><input form="owner" name="named" value="3"></template></form><template><input form="owner" name="draft" value="4"></template>',
    );

    expect($('#owner').serializeArray()).toStrictEqual([
      { name: 'own', value: '1' },
    ]);
  });

  it('should leave out controls outside the HTML namespace', () => {
    const $ = load(
      '<form id="owner"><svg><input name="inside" value="1"></svg></form><svg><input form="owner" name="outside" value="2"></svg><input form="owner" name="html" value="3">',
    );

    expect($('#owner').serializeArray()).toStrictEqual([
      { name: 'html', value: '3' },
    ]);
  });

  it('should include external controls of a form inside another selected form', () => {
    const $ = load('<form></form><input form="inner" name="out" value="1">');
    $('form').append('<form id="inner"></form>');

    expect($('form').serializeArray()).toStrictEqual([
      { name: 'out', value: '1' },
    ]);
  });

  it('should see changes made directly on nodes', () => {
    const $ = load(
      '<form id="owner"></form><input name="late" value="1"><input form="owner" name="out" value="2">',
    );
    const $form = $('#owner');
    const [late, out] = $('input');
    expect($form.serializeArray()).toStrictEqual([{ name: 'out', value: '2' }]);

    late.attribs['form'] = 'owner';
    delete out.attribs['form'];
    expect($form.serializeArray()).toStrictEqual([
      { name: 'late', value: '1' },
    ]);
  });
});
