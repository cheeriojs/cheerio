import type { Element } from 'domhandler';
import { beforeEach, describe, expect, it } from 'vitest';

import { fruits } from '../__fixtures__/fixtures.js';
import { type Cheerio, type CheerioAPI, load } from '../index.js';

describe('.replaceWith() with multiple targets', () => {
  let $: CheerioAPI;
  let $fruits: Cheerio<Element>;

  beforeEach(() => {
    $ = load(fruits);
    $fruits = $('#fruits');
  });

  it('(elem) : should copy content for every target except the last', () => {
    const $plum = $('<li>Plum <b>!</b></li>');

    $fruits.children().replaceWith($plum);

    expect($fruits.html()).toBe('<li>Plum <b>!</b></li>'.repeat(3));
    expect($fruits.children()[2]).toBe($plum[0]);
  });

  it('(elem) : should use the original for the last target with a parent', () => {
    const $children = $fruits.children();
    const $pear = $children.last().remove();

    $children.replaceWith($pear);

    expect($fruits.html()).toBe('<li class="pear">Pear</li>'.repeat(2));
    expect($fruits.children()[1]).toBe($pear[0]);
  });

  it('(elem) : should use the original for the last distinct target', () => {
    const [apple, orange] = $fruits.children().get();
    const $pear = $('.pear');

    $([apple, orange, apple]).replaceWith($pear);

    expect($fruits.html()).toBe('<li class="pear">Pear</li>'.repeat(2));
    expect($fruits.children()[1]).toBe($pear[0]);
  });

  it.each([
    {
      name: 'a node and its descendant',
      content: (doc: CheerioAPI) => doc('u, i'),
      expected: '<u></u><i></i><u></u><i></i>',
    },
    {
      name: 'a live array of children',
      content: (doc: CheerioAPI) => doc('u')[0].children,
      expected: '<i></i><i></i><u></u>',
    },
    {
      name: 'a node given twice',
      content: (doc: CheerioAPI) => [doc('i')[0], doc('i')[0]],
      expected: '<i></i><i></i><u></u>',
    },
  ])(
    '(elems) : should give each target $name once',
    ({ content, expected }) => {
      const doc = load('<p></p><p></p><u><i></i></u>', null, false);

      doc('p').replaceWith(content(doc));

      expect(doc.html()).toBe(expected);
    },
  );

  it('(elems) : should remove a target after a live array was emptied', () => {
    const doc = load('<section><p><i></i></p></section>', null, false);

    doc('section, i').replaceWith(doc('p')[0].children);

    expect(doc.html()).toBe('');
  });
});
