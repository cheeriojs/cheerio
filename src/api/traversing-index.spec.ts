import { describe, expect, it } from 'vitest';

import { load } from '../index.js';

describe('.index()', () => {
  it('counts element siblings of a top-level element in a fragment', () => {
    const $fragment = load('<i></i>text<b></b>', null, false);
    expect($fragment('b').index()).toBe(1);
  });

  it('counts element siblings of the root element of a document', () => {
    expect(load('<!doctype html><html></html>')('html').index()).toBe(0);
  });

  it('counts element siblings of a text node', () => {
    const $text = load('<p><i></i>text<b></b></p>')('p').contents().eq(1);
    expect($text.index()).toBe(1);
  });

  it('returns -1 for a node its parent no longer lists', () => {
    const doc = load('<b>inside</b><template><em>old</em></template>');
    const old = doc('template').contents();
    doc('b').wrapInner(doc('template'));
    expect(old.index()).toBe(-1);
  });
});
