import { type AnyNode, Document, Element, type ParentNode } from 'domhandler';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  divcontainers,
  fruits,
  mixedText,
  unwrapspans,
} from '../__fixtures__/fixtures.js';
import { type Cheerio, type CheerioAPI, load } from '../index.js';
import { load as loadSlim } from '../slim.js';

describe('$(...)', () => {
  let $: CheerioAPI;
  let $fruits: Cheerio<Element>;

  beforeEach(() => {
    $ = load(fruits);
    $fruits = $('#fruits');
  });

  it.each(['insertBefore', 'insertAfter'] as const)(
    '.%s preserves the source when the target is empty',
    (method) => {
      const source = $('.apple');
      const originalHtml = $.html();
      const originalParent = source[0].parent;

      expect(source[method]('.missing')).toHaveLength(0);
      expect($.html()).toBe(originalHtml);
      expect(source[0].parent).toBe(originalParent);
    },
  );

  describe('insertion sibling links', () => {
    it.each([
      {
        name: 'append the last child again',
        move: (doc: CheerioAPI) => doc('main').append(doc('#e')),
        order: 'abcde',
      },
      {
        name: 'insert an existing next sibling after the target',
        move: (doc: CheerioAPI) => doc('#b').after(doc('#c')),
        order: 'abcde',
      },
      {
        name: 'move children from both sides of the insertion point',
        move: (doc: CheerioAPI) => doc('#d').before(doc('#a, #b, #e')),
        order: 'cabed',
      },
      {
        name: 'append empty content',
        move: (doc: CheerioAPI) => doc('main').append(''),
        order: 'abcde',
      },
      {
        name: 'insert empty content after a child',
        move: (doc: CheerioAPI) => doc('#c').after(''),
        order: 'abcde',
      },
      {
        name: 'replace a child with empty content',
        move: (doc: CheerioAPI) => doc('#c').replaceWith(''),
        order: 'abde',
      },
    ])('should preserve links when we $name', ({ move, order }) => {
      const doc = load(
        '<main><i id="a"></i><i id="b"></i><i id="c"></i><i id="d"></i><i id="e"></i></main>',
      );
      const parent = doc('main')[0];
      const original = new Map(
        doc('main')
          .children()
          .get()
          .map((node) => [doc(node).attr('id'), node]),
      );

      move(doc);

      const children = doc('main').contents().get();
      expect(children.map((node) => doc(node).attr('id')).join('')).toBe(order);
      for (const [index, node] of children.entries()) {
        expect(node).toBe(original.get(order[index]));
        expect(node.parent).toBe(parent);
        expect(node.prev).toBe(children[index - 1] ?? null);
        expect(node.next).toBe(children[index + 1] ?? null);
      }
    });

    it('should preserve links around an existing wrapper', () => {
      const doc = load(
        '<main><section id="wrapper"></section><i id="target"></i><i id="tail"></i></main>',
      );
      const wrapper = doc('#wrapper');
      const target = doc('#target');
      const tail = doc('#tail');

      target.wrap(wrapper);

      expect(doc('main').children().get()).toEqual([wrapper[0], tail[0]]);
      expect(wrapper.children()[0]).toBe(target[0]);
      expect(wrapper[0].prev).toBeNull();
      expect(wrapper[0].next).toBe(tail[0]);
      expect(tail[0].prev).toBe(wrapper[0]);
      expect(tail[0].next).toBeNull();
    });
  });

  describe('cyclic insertion', () => {
    it.each([
      {
        name: 'append',
        html: '<p id="out"></p><div id="a"><p id="in"></p></div>',
        move: (doc: CheerioAPI) => doc('p').append(doc('#a'), '<i></i>'),
        expected:
          '<p id="out"><div id="a"><p id="in"></p></div><i></i></p><div id="a"><p id="in"><i></i></p></div>',
      },
      {
        // Checking `<b>` walks up past `<section>` before `<section>` is checked.
        name: 'append after a larger node',
        html: '<div><section><p></p></section></div><b><i></i><i></i></b>',
        move: (doc: CheerioAPI) => doc('p').append(doc('b'), doc('section')),
        expected: '<div><section><p><b><i></i><i></i></b></p></section></div>',
      },
      {
        name: 'replaceWith',
        html: '<i id="a"></i><i id="b"></i><i id="c"></i>',
        move: (doc: CheerioAPI) => doc('#b').replaceWith(doc('#b')),
      },
      {
        // `<i>` is as many steps below `<b>` as `<b>` has descendants.
        name: 'replaceWith a later target as deep as the content',
        html: '<u></u><s></s><b><i></i></b>',
        move: (doc: CheerioAPI) => doc('u, s, i').replaceWith(doc('b')),
        expected: '<b><i></i></b>',
      },
      {
        // The nested content is the first child of `<a>`.
        name: 'replaceWith a later target after content left other content',
        html: '<x><s></s></x><u></u><a><b><i><i><i></i></i></i></b><c><q><q><q><q><q><q><q><q></q></q></q></q></q></q></q></q></c></a>',
        move: (doc: CheerioAPI) =>
          doc('s, u, q:empty').replaceWith(doc('x, a, b')),
        expected:
          '<x><s></s></x><a><c><q><q><q><q><q><q><q><q></q></q></q></q></q></q></q></q></c></a><b><i><i><i></i></i></i></b>',
      },
      {
        // Three siblings precede the nested content `#b`.
        name: 'replaceWith a later target after moving nested content preceded by siblings',
        html: '<div id="c"><i></i></div><u></u><div id="a"><b></b><b></b><b></b><div id="b"></div><span><span><span><span><span><em></em></span></span></span></span></span></div>',
        move: (doc: CheerioAPI) => doc('i, u, em').replaceWith(doc('div')),
        expected:
          '<div id="c"><i></i></div><div id="a"><b></b><b></b><b></b><span><span><span><span><span><em></em></span></span></span></span></span></div><div id="b"></div>',
      },
      {
        name: 'insertAfter',
        html: '<ul><li>1</li><li>2</li></ul>',
        move: (doc: CheerioAPI) => doc('li').insertAfter('li'),
      },
      {
        name: 'insertBefore',
        html: '<div><p>x</p></div>',
        move: (doc: CheerioAPI) => doc('div').insertBefore('p'),
      },
      {
        name: 'wrap',
        html: '<div><p>x</p></div>',
        move: (doc: CheerioAPI) => doc('p').wrap(doc('div')),
      },
      {
        name: 'html',
        html: '<div><p>x</p></div>',
        move: (doc: CheerioAPI) => doc('p').html(doc('div')),
      },
    ])(
      '$name should skip moving a node into itself',
      ({ html, move, expected = html }) => {
        const doc = load(html);

        move(doc);

        expect(doc('body').html()).toBe(expected);
      },
    );

    it.each([
      {
        name: 'appending to each element',
        move: (doc: CheerioAPI) => {
          for (const div of doc('div').toArray()) doc(div).append('<b>x</b>');
        },
      },
      {
        name: 'moving the children of the innermost element',
        move: (doc: CheerioAPI) => {
          const inner = doc('div').last();
          for (let i = 0; i < 1000; i++) inner.append(inner.children().first());
        },
      },
      {
        name: 'moving a child of the innermost element with another node',
        move: (doc: CheerioAPI) => {
          const inner = doc('div').last();
          const section = doc('section');
          for (let i = 0; i < 1000; i++) inner.append('<b>x</b>', section);
        },
      },
      {
        name: 'replacing nested elements with one subtree',
        move: (doc: CheerioAPI) => {
          doc('div').last().append('<p><i></i></p>'.repeat(1000));
          doc('i').replaceWith(doc('section'));
        },
      },
      {
        name: 'replacing nested elements with an ancestor',
        move: (doc: CheerioAPI) => doc('span').replaceWith(doc('div').first()),
      },
      {
        name: 'moving an ancestor after the elements',
        move: (doc: CheerioAPI) => doc('div').first().insertAfter('div'),
      },
      {
        name: 'moving the elements after themselves',
        move: (doc: CheerioAPI) => doc('div').insertAfter('div'),
      },
      {
        name: 'inserting nodes after the innermost element',
        move: (doc: CheerioAPI) => {
          const inner = doc('div').last();
          for (let i = 0; i < 1000; i++) {
            doc('<b><i></i></b>').insertAfter(inner);
          }
        },
      },
    ])('should stay linear when $name of a deep chain', ({ move }) => {
      const length = 1000;
      const doc = load(
        `${'<div>'.repeat(length)}<p></p><section>${'<span>'.repeat(length)}${'</span>'.repeat(length)}</section>${'</div>'.repeat(length)}`,
      );
      const counts = { reads: 0 };
      for (const div of doc('div').toArray()) {
        let { parent } = div;
        Object.defineProperty(div, 'parent', {
          get() {
            counts.reads++;
            return parent;
          },
          set(value: ParentNode | null) {
            parent = value;
          },
        });
      }

      move(doc);

      expect(counts.reads).toBeLessThan(10 * length);
    });

    it.each([
      {
        name: 'appending',
        move: (doc: CheerioAPI) => doc('p').append(doc('div')),
        inserted: 'p > div',
      },
      {
        name: 'replacing a target with',
        move: (doc: CheerioAPI) => doc('p').replaceWith(doc('div')),
        inserted: 'section > div',
      },
    ])(
      'should walk up from the target once when $name nested elements',
      ({ move, inserted }) => {
        const length = 1000;
        const doc = load(
          `<main>${'<div>'.repeat(length)}${'</div>'.repeat(length)}</main>${'<section>'.repeat(length)}<p></p>${'</section>'.repeat(length)}`,
        );
        const divs = doc('div').toArray();
        const counts = { reads: 0 };
        for (const section of doc('section').toArray()) {
          let { parent } = section;
          Object.defineProperty(section, 'parent', {
            get() {
              counts.reads++;
              return parent;
            },
            set(value: ParentNode | null) {
              parent = value;
            },
          });
        }

        move(doc);

        expect(counts.reads).toBeLessThanOrEqual(length);
        const nodes = doc(inserted).toArray();
        expect(nodes).toHaveLength(length);
        expect(nodes.every((node, i) => node === divs[i])).toBe(true);
      },
    );

    it.each([
      {
        name: 'setting the content of',
        move: (doc: CheerioAPI, targets: Cheerio<Element>) =>
          targets.html(doc('<b><i></i></b>')),
        inserted: 2,
      },
      {
        name: 'replacing',
        move: (doc: CheerioAPI, targets: Cheerio<Element>) =>
          targets.replaceWith(doc('<b><i></i></b>')),
        inserted: 1,
      },
      {
        name: 'inserting nodes after',
        move: (doc: CheerioAPI, targets: Cheerio<Element>) =>
          doc('<b><i></i></b>').insertAfter(targets),
        inserted: 2,
      },
    ])(
      'should check later targets within the content size when $name two children of each element',
      ({ move, inserted }) => {
        const length = 1000;
        const doc = load('<div><p></p><p></p>'.repeat(length));
        const divs = doc('div').toArray();
        const counts = { reads: 0 };
        for (const div of divs) {
          let { parent } = div;
          Object.defineProperty(div, 'parent', {
            get() {
              counts.reads++;
              return parent;
            },
            set(value: ParentNode | null) {
              parent = value;
            },
          });
        }

        for (const div of divs) move(doc, doc(div).children('p'));

        expect(counts.reads).toBeLessThanOrEqual(length);
        expect(doc('b')).toHaveLength(inserted * length);
      },
    );

    it('should bound parent reads after nested content moves', () => {
      const length = 1000;
      // Moving `<b>` beside `<a>` puts the unrelated `<section>` immediately after it.
      const doc = load(
        `<a><b><i><i><i><i></i></i></i></i></b></a><u></u><section>${'<span>'.repeat(length)}${'</span>'.repeat(length)}</section>${'<w>'.repeat(length)}<t></t>${'</w>'.repeat(length)}`,
      );
      const counts = { reads: 0 };
      for (const w of doc('w').toArray()) {
        let { parent } = w;
        Object.defineProperty(w, 'parent', {
          get() {
            counts.reads++;
            return parent;
          },
          set(value: ParentNode | null) {
            parent = value;
          },
        });
      }

      doc('i:empty, u, t').replaceWith(doc('a, b'));

      expect(counts.reads).toBeLessThan(10);
      expect(doc('t')).toHaveLength(0);
    });

    it('should check the wrappers of nested elements in linear work', () => {
      const length = 1000;
      const doc = load(`${'<div>'.repeat(length)}<i></i>`);
      const counts = { reads: 0 };
      for (const div of doc('div').toArray()) {
        let { children } = div;
        Object.defineProperty(div, 'children', {
          get() {
            counts.reads++;
            return children;
          },
          set(value: AnyNode[]) {
            children = value;
          },
        });
      }

      doc('div').wrap('<s></s>');

      // The cycle check walks the wrapper's descendants through `children`.
      expect(counts.reads).toBeLessThan(10 * length);
      expect(doc('s > div')).toHaveLength(length);
    });

    it.each([
      {
        name: 'replacing them with nothing',
        move: (doc: CheerioAPI) => doc('p').replaceWith([]),
        expected: '',
      },
      {
        name: 'replacing them with one node without children',
        move: (doc: CheerioAPI) => doc('p').replaceWith(doc('<b></b>')),
        expected: '<b></b>',
      },
      {
        name: 'moving one node without children after them',
        move: (doc: CheerioAPI) => doc('<b></b>').insertAfter('p'),
        expected: '<p>1</p><b></b><p>2</p><b></b>',
      },
      {
        name: 'setting their content to one node without children',
        move: (doc: CheerioAPI) => doc('p').html(doc('<b></b>')),
        expected: '<p><b></b></p><p><b></b></p>',
      },
    ])('should not read above the targets when $name', ({ move, expected }) => {
      const doc = load('<main><p>1</p><p>2</p></main>');
      const [main] = doc('main').toArray();
      let reads = 0;
      let { parent } = main;
      Object.defineProperty(main, 'parent', {
        get() {
          reads++;
          return parent;
        },
        set(value: ParentNode | null) {
          parent = value;
        },
      });

      move(doc);

      expect(reads).toBe(0);
      expect(doc('main').html()).toBe(expected);
    });

    it('should check changing replacement content against each target', () => {
      const doc = load(
        '<section><i id="a"></i></section><div id="x"><i id="b"></i></div><b id="y"><u></u></b>',
      );

      // `#x` moves into the `<section>`, then holds `#b`, which `#y` replaces.
      doc('i').replaceWith((i) => doc(i === 0 ? '#x' : '#y'));

      expect(doc('body').html()).toBe(
        '<section><div id="x"><b id="y"><u></u></b></div></section>',
      );
    });

    it('should check each callback result, even when it is the same nodes', () => {
      const doc = load(
        '<i id="a"></i><section id="r"><div id="g"><i id="b"></i><i id="c"></i></div></section>',
      );
      const replacement = doc('#r');

      // The last call moves `#g` (with `#c`) out of `#r`, then `#c` into `#b`.
      doc('i').replaceWith((i) => {
        if (i === 2) {
          doc('#r').after(doc('#g'));
          doc('#b').append(doc('#c'));
        }
        return replacement;
      });

      expect(doc('body').html()).toBe(
        '<div id="g"><i id="b"><section id="r"></section></i></div>',
      );
      expect(doc('#b > #r')[0]).toBe(replacement[0]);
    });

    it('should not call the callback for a detached target', () => {
      const doc = load('<i id="a"></i><i id="b"></i>');
      const calls: number[] = [];

      doc('i').replaceWith((i) => {
        calls.push(i);
        if (i === 0) doc('#b').remove();
        return '<u></u>';
      });

      expect(calls).toEqual([0]);
    });
  });

  describe('.wrap', () => {
    it('(Cheerio object) : should insert the element and add selected element(s) as its child', () => {
      const $redFruits = $('<div class="red-fruits"></div>');
      $('.apple').wrap($redFruits);

      expect($fruits.children().eq(0).hasClass('red-fruits')).toBe(true);
      expect($('.red-fruits').children().eq(0).hasClass('apple')).toBe(true);
      expect($fruits.children().eq(1).hasClass('orange')).toBe(true);
      expect($redFruits.children()).toHaveLength(1);
    });

    it('(element) : should wrap the base element correctly', () => {
      $('ul').wrap('<a></a>');
      expect($('body').children()[0].tagName).toBe('a');
    });

    it('(document) : should ignore document node', () => {
      const html = $.html();
      $.root().wrap('<a></a>');
      expect($.root()[0]).toHaveProperty('type', 'root');
      expect($.root()[0].parent).toBeNull();
      expect($.html()).toBe(html);
    });

    it('(Cheerio object) : should detach an existing wrapper for removed elements', () => {
      const $wrapper = $('<section><b></b></section>').appendTo($fruits);
      const $children = $fruits.children('li').remove();

      $children.wrap($wrapper);

      expect($children.parents('section')).toHaveLength(3);
      expect($wrapper[0].parent).toBeNull();
      expect($wrapper[0].prev).toBeNull();
      expect($wrapper[0].next).toBeNull();
      expect($fruits.children()).toHaveLength(0);
    });

    it('(selector) : should wrap a removed element with a copy from the document', () => {
      const $apple = $('.apple').remove();

      $apple.wrap('.orange');

      expect($apple.parent().hasClass('orange')).toBe(true);
      expect($apple.parent().children()[0]).toBe($apple[0]);
      expect($('.orange')).toHaveLength(1);
      expect($('.apple')).toHaveLength(0);
    });

    it('(element) : should insert the element and add selected element(s) as its child', () => {
      const $redFruits = $('<div class="red-fruits"></div>');
      $('.apple').wrap($redFruits[0]);

      expect($fruits.children()[0]).toBe($redFruits[0]);
      expect($redFruits.children()).toHaveLength(1);
      expect($redFruits.children()[0]).toBe($('.apple')[0]);
      expect($fruits.children()[1]).toBe($('.orange')[0]);
    });

    it('(html) : should insert the markup and add selected element(s) as its child', () => {
      $('.apple').wrap('<div class="red-fruits"> </div>');
      expect($fruits.children().eq(0).hasClass('red-fruits')).toBe(true);
      expect($('.red-fruits').children().eq(0).hasClass('apple')).toBe(true);
      expect($fruits.children().eq(1).hasClass('orange')).toBe(true);
      expect($('.red-fruits').children()).toHaveLength(1);
    });

    it('(html) : discards extraneous markup', () => {
      $('.apple').wrap('<div></div><p></p>');
      expect($('div')).toHaveLength(1);
      expect($('p')).toHaveLength(0);
    });

    it('(html) : wraps with nested elements', () => {
      const $orangeFruits = $(
        '<div class="orange-fruits"><div class="and-stuff"></div></div>',
      );
      $('.orange').wrap($orangeFruits);

      expect($fruits.children().eq(1).hasClass('orange-fruits')).toBe(true);
      expect($('.orange-fruits').children().eq(0).hasClass('and-stuff')).toBe(
        true,
      );
      expect($fruits.children().eq(2).hasClass('pear')).toBe(true);
      expect($('.orange-fruits').children()).toHaveLength(1);
    });

    it('(html) : should only worry about the first tag children', () => {
      const delicious = '<span> This guy is delicious: <b></b></span>';
      $('.apple').wrap(delicious);
      expect($('b>.apple')).toHaveLength(1);
    });

    it('(selector) : wraps the content with a copy of the first matched element', () => {
      $('.apple').wrap('.orange, .pear');

      const $oranges = $('.orange');
      expect($('.pear')).toHaveLength(1);
      expect($oranges).toHaveLength(2);
      expect($oranges.eq(0).parent()[0]).toBe($fruits[0]);
      expect($oranges.eq(0).children()).toHaveLength(1);
      expect($oranges.eq(0).children()[0]).toBe($('.apple')[0]);
      expect($('.apple').parent()[0]).toBe($oranges[0]);
      expect($oranges.eq(1).children()).toHaveLength(0);
    });

    it('(fn) : should invoke the provided function with the correct arguments and context', () => {
      const $children = $fruits.children();
      const args: [number, AnyNode][] = [];
      const thisValues: AnyNode[] = [];

      $children.wrap(function (...myArgs) {
        args.push(myArgs);
        thisValues.push(this);
        return '';
      });

      expect(args).toStrictEqual([
        [0, $children[0]],
        [1, $children[1]],
        [2, $children[2]],
      ]);
      expect(thisValues).toStrictEqual([
        $children[0],
        $children[1],
        $children[2],
      ]);
    });

    it('(fn) : should use the returned HTML to wrap each element', () => {
      const $children = $fruits.children();
      const tagNames = ['div', 'span', 'p'];

      $children.wrap(() => `<${tagNames.shift()}>`);

      expect($fruits.find('div')).toHaveLength(1);
      expect($fruits.find('div')[0]).toBe($fruits.children()[0]);
      expect($fruits.find('.apple')).toHaveLength(1);
      expect($fruits.find('.apple').parent()[0]).toBe($fruits.find('div')[0]);

      expect($fruits.find('span')).toHaveLength(1);
      expect($fruits.find('span')[0]).toBe($fruits.children()[1]);
      expect($fruits.find('.orange')).toHaveLength(1);
      expect($fruits.find('.orange').parent()[0]).toBe($fruits.find('span')[0]);

      expect($fruits.find('p')).toHaveLength(1);
      expect($fruits.find('p')[0]).toBe($fruits.children()[2]);
      expect($fruits.find('.pear')).toHaveLength(1);
      expect($fruits.find('.pear').parent()[0]).toBe($fruits.find('p')[0]);
    });

    it('(fn) : should use the returned Cheerio object to wrap each element', () => {
      const $children = $fruits.children();
      const tagNames = ['span', 'p', 'div'];

      $children.wrap(() => $(`<${tagNames.shift()}>`));

      expect($fruits.find('span')).toHaveLength(1);
      expect($fruits.find('span')[0]).toBe($fruits.children()[0]);
      expect($fruits.find('.apple')).toHaveLength(1);
      expect($fruits.find('.apple').parent()[0]).toBe($fruits.find('span')[0]);

      expect($fruits.find('p')).toHaveLength(1);
      expect($fruits.find('p')[0]).toBe($fruits.children()[1]);
      expect($fruits.find('.orange')).toHaveLength(1);
      expect($fruits.find('.orange').parent()[0]).toBe($fruits.find('p')[0]);

      expect($fruits.find('div')).toHaveLength(1);
      expect($fruits.find('div')[0]).toBe($fruits.children()[2]);
      expect($fruits.find('.pear')).toHaveLength(1);
      expect($fruits.find('.pear').parent()[0]).toBe($fruits.find('div')[0]);
    });

    it('($(...)) : for each element it should add a wrapper element and add the selected element as its child', () => {
      const $fruitDecorator = $('<div class="fruit-decorator"></div>');
      $('li').wrap($fruitDecorator);
      expect($fruits.children().eq(0).hasClass('fruit-decorator')).toBe(true);
      expect($fruits.children().eq(0).children().eq(0).hasClass('apple')).toBe(
        true,
      );
      expect($fruits.children().eq(1).hasClass('fruit-decorator')).toBe(true);
      expect($fruits.children().eq(1).children().eq(0).hasClass('orange')).toBe(
        true,
      );
      expect($fruits.children().eq(2).hasClass('fruit-decorator')).toBe(true);
      expect($fruits.children().eq(2).children().eq(0).hasClass('pear')).toBe(
        true,
      );
    });
  });

  describe('.wrapInner', () => {
    it('(document) : should ignore a selector wrapper without ancestors', () => {
      const root = $.root();
      const html = $.html();

      expect(root.wrapInner('.orange')).toBe(root);
      expect($.html()).toBe(html);
    });

    it('(selector) : should wrap the contents of a removed element', () => {
      const doc = load(
        '<span>hello</span><section id="template"><b></b></section>',
      );
      const item = doc('span').remove();
      item.wrapInner('#template');

      expect(item.html()).toBe('<section id="template"><b>hello</b></section>');
      expect(doc('#template').html()).toBe('<b></b>');
    });

    it('(Cheerio object) : should insert the element and add selected element(s) as its parent', () => {
      const $container = $('<div class="container"></div>') as Cheerio<Element>;
      $fruits.wrapInner($container);

      expect($fruits.children()[0]).toBe($container[0]);
      expect($container[0].parent).toBe($fruits[0]);
      expect($container[0].children[0]).toBe($('.apple')[0]);
      expect($container[0].children[1]).toBe($('.orange')[0]);
      expect($('.apple')[0].parent).toBe($container[0]);
      expect($fruits.children()).toHaveLength(1);
      expect($container.children()).toHaveLength(3);
    });

    it('(element) : should insert the element and add selected element(s) as its parent', () => {
      const $container = $('<div class="container"></div>') as Cheerio<Element>;
      $fruits.wrapInner($container[0]);

      expect($fruits.children()[0]).toBe($container[0]);
      expect($container[0].parent).toBe($fruits[0]);
      expect($container[0].children[0]).toBe($('.apple')[0]);
      expect($container[0].children[1]).toBe($('.orange')[0]);
      expect($('.apple')[0].parent).toBe($container[0]);
      expect($fruits.children()).toHaveLength(1);
      expect($container.children()).toHaveLength(3);
    });

    it('(html) : should ignore text nodes', () => {
      const $test = load(mixedText);
      $test($test('body')[0].children).wrapInner('<test>');

      expect($test('body').html()).toBe(
        '<a><test>1</test></a>TEXT<b><test>2</test></b>',
      );
    });

    it('(html) : should insert the element and add selected element(s) as its parent', () => {
      $fruits.wrapInner('<div class="container"></div>');

      expect($fruits.children()[0]).toBe($('.container')[0]);
      expect($('.container')[0].parent).toBe($fruits[0]);
      expect($('.container')[0].children[0]).toBe($('.apple')[0]);
      expect($('.container')[0].children[1]).toBe($('.orange')[0]);
      expect($('.apple')[0].parent).toBe($('.container')[0]);
      expect($fruits.children()).toHaveLength(1);
      expect($('.container').children()).toHaveLength(3);
    });

    it("(selector) : should wrap the html of the element with the selector's first match", () => {
      $('.apple').wrapInner('.orange, .pear');
      const $oranges = $('.orange');
      expect($('.pear')).toHaveLength(1);
      expect($oranges).toHaveLength(2);
      expect($oranges.eq(0).parent()[0]).toBe($('.apple')[0]);
      expect($oranges.eq(0).text()).toBe('Apple');
      expect($('.apple').eq(0).children()[0]).toBe($oranges[0]);
      expect($oranges.eq(1).parent()[0]).toBe($fruits[0]);
      expect($oranges.eq(1).text()).toBe('Orange');
    });

    it('(fn) : should invoke the provided function with the correct arguments and context', () => {
      const $children = $fruits.children();
      const args: [number, AnyNode][] = [];
      const thisValues: AnyNode[] = [];

      $children.wrapInner(function (...myArgs) {
        args.push(myArgs);
        thisValues.push(this);
        return this;
      });

      expect(args).toStrictEqual([
        [0, $children[0]],
        [1, $children[1]],
        [2, $children[2]],
      ]);
      expect(thisValues).toStrictEqual([
        $children[0],
        $children[1],
        $children[2],
      ]);
    });

    it("(fn) : should use the returned HTML to wrap each element's contents", () => {
      const $children = $fruits.children();
      const tagNames = ['div', 'span', 'p'];

      $children.wrapInner(() => `<${tagNames.shift()}>`);

      expect($fruits.find('div')).toHaveLength(1);
      expect($fruits.find('div')[0]).toBe($('.apple').children()[0]);
      expect($fruits.find('.apple')).toHaveLength(1);

      expect($fruits.find('span')).toHaveLength(1);
      expect($fruits.find('span')[0]).toBe($('.orange').children()[0]);
      expect($fruits.find('.orange')).toHaveLength(1);

      expect($fruits.find('p')).toHaveLength(1);
      expect($fruits.find('p')[0]).toBe($('.pear').children()[0]);
      expect($fruits.find('.pear')).toHaveLength(1);
    });

    it("(fn) : should use the returned Cheerio object to wrap each element's contents", () => {
      const $children = $fruits.children();
      const tags = [$('<div></div>'), $('<span></span>'), $('<p></p>')];

      $children.wrapInner(() => tags.shift()!);

      expect($fruits.find('div')).toHaveLength(1);
      expect($fruits.find('div')[0]).toBe($('.apple').children()[0]);
      expect($fruits.find('.apple')).toHaveLength(1);

      expect($fruits.find('span')).toHaveLength(1);
      expect($fruits.find('span')[0]).toBe($('.orange').children()[0]);
      expect($fruits.find('.orange')).toHaveLength(1);

      expect($fruits.find('p')).toHaveLength(1);
      expect($fruits.find('p')[0]).toBe($('.pear').children()[0]);
      expect($fruits.find('.pear')).toHaveLength(1);
    });

    it('($(...)) : for each element it should add a wrapper element and add the selected element as its child', () => {
      const $fruitDecorator = $('<div class="fruit-decorator"></div>');
      const $children = $fruits.children();
      $('li').wrapInner($fruitDecorator);

      expect($('.fruit-decorator')).toHaveLength(3);
      expect($children.eq(0).children().eq(0).hasClass('fruit-decorator')).toBe(
        true,
      );
      expect($children.eq(0).hasClass('apple')).toBe(true);
      expect($children.eq(1).children().eq(0).hasClass('fruit-decorator')).toBe(
        true,
      );
      expect($children.eq(1).hasClass('orange')).toBe(true);
      expect($children.eq(2).children().eq(0).hasClass('fruit-decorator')).toBe(
        true,
      );
      expect($children.eq(2).hasClass('pear')).toBe(true);
    });

    it('(html) : wraps with nested elements', () => {
      const $badOrangeJoke = $(
        '<div class="orange-you-glad"><div class="i-didnt-say-apple"></div></div>',
      );
      $('.orange').wrapInner($badOrangeJoke);

      expect($('.orange').children().eq(0).hasClass('orange-you-glad')).toBe(
        true,
      );
      expect(
        $('.orange-you-glad').children().eq(0).hasClass('i-didnt-say-apple'),
      ).toBe(true);
      expect($fruits.children().eq(2).hasClass('pear')).toBe(true);
      expect($('.orange-you-glad').children()).toHaveLength(1);
    });

    it('(html) : should only worry about the first tag children', () => {
      const delicious = '<span> This guy is delicious: <b></b></span>';
      $('.apple').wrapInner(delicious);
      expect($('.apple>span>b')).toHaveLength(1);
      expect($('.apple>span>b').text()).toBe('Apple');
    });
  });

  describe('.unwrap', () => {
    let $elem: CheerioAPI;

    beforeEach(() => {
      $elem = load(unwrapspans);
    });

    it('() : should be unwrap span elements', () => {
      const abcd = $elem('#unwrap1 > span, #unwrap2 > span').get();
      const abcdef = $elem('#unwrap span').get();

      // Make #unwrap1 and #unwrap2 go away
      expect(
        $elem('#unwrap1 span').add('#unwrap2 span:first-child').unwrap(),
      ).toHaveLength(3);

      /*
       * .toEqual
       *  all four spans should still exist
       */
      expect($elem('#unwrap > span').get()).toEqual(abcd);

      // Make all b elements in #unwrap3 go away
      expect($elem('#unwrap3 span').unwrap().get()).toEqual(
        $elem('#unwrap3 > span').get(),
      );

      // Make #unwrap3 go away
      expect($elem('#unwrap3 span').unwrap().get()).toEqual(
        $elem('#unwrap > span.unwrap3').get(),
      );

      // #unwrap only contains 6 child spans
      expect($elem('#unwrap').children().get()).toEqual(abcdef);

      // Make the 6 spans become children of body
      expect($elem('#unwrap > span').unwrap().get()).toEqual(
        $elem('body > span.unwrap').get(),
      );

      // Can't unwrap children of body
      expect($elem('body > span.unwrap').unwrap().get()).toEqual(
        $elem('body > span.unwrap').get(),
      );

      // Can't unwrap children of body
      expect($elem('body > span.unwrap').unwrap().get()).toEqual(abcdef);

      // Can't unwrap children of body
      expect($elem('body > span.unwrap').get()).toEqual(abcdef);
    });

    it('(selector) : should only unwrap element parent what specified', () => {
      const abcd = $elem('#unwrap1 > span, #unwrap2 > span').get();

      // Shouldn't unwrap, no match
      $elem('#unwrap1 span').unwrap('#unwrap2');
      expect($elem('#unwrap1')).toHaveLength(1);

      // Shouldn't unwrap, no match
      $elem('#unwrap1 span').unwrap('span');
      expect($elem('#unwrap1')).toHaveLength(1);

      // Unwraps
      $elem('#unwrap1 span').unwrap('#unwrap1');
      expect($elem('#unwrap1')).toHaveLength(0);

      // Should not unwrap - unmatched unwrap
      $elem('#unwrap2 span').unwrap('quote');
      expect($elem('#unwrap > span')).toHaveLength(2);

      // Check return values - matched unwrap
      $elem('#unwrap2 span').unwrap('#unwrap2');
      expect($elem('#unwrap > span').get()).toEqual(abcd);
    });
  });

  describe('.wrapAll', () => {
    let doc: CheerioAPI;
    let $inner: Cheerio<Element>;

    beforeEach(() => {
      doc = load(divcontainers);
      $inner = doc('.inner');
    });

    it('(document) : should ignore document node', () => {
      const html = doc.html();
      let calls = 0;
      doc.root().wrapAll(() => {
        calls++;
        return '<section></section>';
      });

      expect(calls).toBe(1);
      expect(doc.root()[0].parent).toBeNull();
      expect(doc.html()).toBe(html);
    });

    it('(Cheerio object) : should detach an existing wrapper for removed elements', () => {
      const $wrapper = doc('#new');
      $inner.remove().wrapAll($wrapper);

      expect($inner.parents('#new')[0]).toBe($wrapper[0]);
      expect($wrapper[0].parent).toBeNull();
      expect($wrapper[0].prev).toBeNull();
      expect($wrapper[0].next).toBeNull();
      expect(doc('.inner')).toHaveLength(0);
    });

    it('(Cheerio object) : should insert the element and wrap elements with it', () => {
      $inner.wrapAll(doc('#new'));
      const $container = doc('.container');
      const $wrap = doc('b');

      expect($container).toHaveLength(2);
      expect($container[0].children).toHaveLength(1);
      expect($container[1].children).toHaveLength(0);
      expect($container[0].children[0]).toBe(doc('#new')[0]);

      expect($inner).toHaveLength(4);
      expect($wrap[0].children).toHaveLength(4);
      expect($inner[0].parent).toBe($wrap[0]);
      expect($inner[1].parent).toBe($wrap[0]);
      expect($inner[2].parent).toBe($wrap[0]);
      expect($inner[3].parent).toBe($wrap[0]);
    });

    it('(html) : should wrap elements with it', () => {
      $inner.wrapAll('<div class="wrap"></div>');
      const $container = doc('.container');
      const $wrap = doc('.wrap');

      expect($inner).toHaveLength(4);
      expect($container).toHaveLength(2);
      expect($wrap).toHaveLength(1);
      expect($wrap[0].children).toHaveLength(4);
      expect($container[0].children).toHaveLength(1);
      expect($container[1].children).toHaveLength(0);
      expect($inner[0].parent).toBe($wrap[0]);
      expect($inner[1].parent).toBe($wrap[0]);
      expect($inner[2].parent).toBe($wrap[0]);
      expect($inner[3].parent).toBe($wrap[0]);
      expect($wrap[0].parent).toBe($container[0]);
      expect($container[0].children[0]).toBe($wrap[0]);
    });

    it('(html) : should wrap single element with it', () => {
      const parent = doc('<p>').wrapAll('<div></div>').parent();
      expect(parent).toHaveLength(1);
      expect(parent.is('div')).toBe(true);
    });

    it('(selector) : should find element from dom, wrap elements with it', () => {
      $inner.wrapAll('#new');
      const $container = doc('.container');
      const $wrap = doc('b');
      const $new = doc('#new');

      expect($inner).toHaveLength(4);
      expect($container).toHaveLength(2);
      expect($container[0].children).toHaveLength(1);
      expect($container[1].children).toHaveLength(0);
      expect($wrap[0].children).toHaveLength(4);
      expect($inner[0].parent).toBe($wrap[0]);
      expect($inner[1].parent).toBe($wrap[0]);
      expect($inner[2].parent).toBe($wrap[0]);
      expect($inner[3].parent).toBe($wrap[0]);
      expect($new[0].parent).toBe($container[0]);
      expect($container[0].children[0]).toBe($new[0]);
    });

    it('(function) : check execution', () => {
      const $container = doc('.container');
      const p = $container[0].parent;

      const result = $container.wrapAll(
        () => "<div class='red'><div class='tmp'></div></div>",
      );

      expect(result.parent()).toHaveLength(1);
      expect($container.eq(0).parent().parent().is('.red')).toBe(true);
      expect($container.eq(1).parent().parent().is('.red')).toBe(true);
      expect($container.eq(0).parent().parent().parent().is(p)).toBe(true);
    });

    it('(function) : check execution characteristics', () => {
      const $new = doc('#new');
      let i = 0;

      doc('no-result').wrapAll(() => {
        i++;
        return '';
      });
      expect(i).toBe(0);

      $new.wrapAll(function (index) {
        expect(this).toBe($new[0]);
        expect(index).toBe(0);
        return this;
      });
    });

    it('(nodes) : should skip text nodes', () => {
      const $text = load(mixedText);
      const $body = $text($text('body')[0].children);

      $body.wrapAll($text('body')[0].children.slice(1));

      expect($text('body').html()).toBe('TEXT<b>2<a>1</a>TEXT<b>2</b></b>');
    });
  });

  describe('.append', () => {
    it('() : should do nothing', () => {
      expect($('#fruits').append()[0].tagName).toBe('ul');
    });

    it('(null) :  should do nothing', () => {
      $fruits.append(null as never);
      expect($fruits.children()).toHaveLength(3);
    });

    it('(html) : should add element as last child', () => {
      $fruits.append('<li class="plum">Plum</li>');
      expect($fruits.children().eq(3).hasClass('plum')).toBe(true);
    });

    it('(html) : should not fail on text nodes', () => {
      expect($(mixedText).append(' UP').html()).toBe('1 UP');
    });

    it('($(...)) : should add element as last child', () => {
      const $plum = $('<li class="plum">Plum</li>');
      $fruits.append($plum);
      expect($fruits.children().eq(3).hasClass('plum')).toBe(true);
    });

    it('(Node) : should add element as last child', () => {
      const plum = $('<li class="plum">Plum</li>')[0];
      $fruits.append(plum);
      expect($fruits.children().eq(3).hasClass('plum')).toBe(true);
    });

    it('(existing Node) : should remove node from previous location', () => {
      const apple = $fruits.children()[0];

      expect($fruits.children()).toHaveLength(3);
      $fruits.append(apple);
      const $children = $fruits.children();

      expect($children).toHaveLength(3);
      expect($children[0]).not.toBe(apple);
      expect($children[2]).toBe(apple);
    });

    it('(existing Node) : should remove existing node from previous location', () => {
      const apple = $fruits.children()[0];
      const $dest = $('<div></div>');

      expect($fruits.children()).toHaveLength(3);
      $dest.append(apple);
      const $children = $fruits.children();

      expect($children).toHaveLength(2);
      expect($children[0]).not.toBe(apple);

      expect($dest.children()).toHaveLength(1);
      expect($dest.children()[0]).toBe(apple);
    });

    it('(existing Node) : should update original direct siblings', () => {
      $('.pear').append($('.orange'));
      expect($('.apple').next()[0]).toBe($('.pear')[0]);
      expect($('.pear').prev()[0]).toBe($('.apple')[0]);
    });

    it('(existing Node) : should clone all but the last occurrence', () => {
      const $originalApple = $('.apple');

      $('.orange, .pear').append($originalApple);

      const $apples = $('.apple');
      expect($apples).toHaveLength(2);
      expect($apples.eq(0).parent()[0]).toBe($('.orange')[0]);
      expect($apples.eq(1).parent()[0]).toBe($('.pear')[0]);
      expect($apples[1]).toBe($originalApple[0]);
    });

    it('(elem) : should NOP if removed', () => {
      const $apple = $('.apple');

      $apple.remove();
      $fruits.append($apple);
      expect($fruits.children().eq(2).hasClass('apple')).toBe(true);
    });

    it('($(...), html) : should add multiple elements as last children', () => {
      const $plum = $('<li class="plum">Plum</li>');
      const grape = '<li class="grape">Grape</li>';
      $fruits.append($plum, grape);
      expect($fruits.children().eq(3).hasClass('plum')).toBe(true);
      expect($fruits.children().eq(4).hasClass('grape')).toBe(true);
    });

    it('(Array) : should append all elements in the array', () => {
      const more = $(
        '<li class="plum">Plum</li><li class="grape">Grape</li>',
      ).get();
      $fruits.append(more);
      expect($fruits.children().eq(3).hasClass('plum')).toBe(true);
      expect($fruits.children().eq(4).hasClass('grape')).toBe(true);
    });

    it('(fn) : should invoke the callback with the correct arguments and context', () => {
      const $fruits = $('#fruits').children();
      const args: [number, string][] = [];
      const thisValues: AnyNode[] = [];

      $fruits.append(function (...myArgs) {
        args.push(myArgs);
        thisValues.push(this);
        return this;
      });

      expect(args).toStrictEqual([
        [0, 'Apple'],
        [1, 'Orange'],
        [2, 'Pear'],
      ]);
      expect(thisValues).toStrictEqual([$fruits[0], $fruits[1], $fruits[2]]);
    });

    it('(fn) : should add returned string as last child', () => {
      const $fruits = $('#fruits').children();

      $fruits.append(() => '<div class="first">');

      const $apple = $fruits.eq(0);
      const $orange = $fruits.eq(1);
      const $pear = $fruits.eq(2);

      expect($apple.find('.first')[0]).toBe($apple.contents()[1]);
      expect($orange.find('.first')[0]).toBe($orange.contents()[1]);
      expect($pear.find('.first')[0]).toBe($pear.contents()[1]);
    });

    it('(fn) : should add returned Cheerio object as last child', () => {
      const $fruits = $('#fruits').children();

      $fruits.append(() => $('<div class="second">'));

      const $apple = $fruits.eq(0);
      const $orange = $fruits.eq(1);
      const $pear = $fruits.eq(2);

      expect($apple.find('.second')[0]).toBe($apple.contents()[1]);
      expect($orange.find('.second')[0]).toBe($orange.contents()[1]);
      expect($pear.find('.second')[0]).toBe($pear.contents()[1]);
    });

    it('(fn) : should add returned Node as last child', () => {
      const $fruits = $('#fruits').children();

      $fruits.append(() => $('<div class="third">')[0]);

      const $apple = $fruits.eq(0);
      const $orange = $fruits.eq(1);
      const $pear = $fruits.eq(2);

      expect($apple.find('.third')[0]).toBe($apple.contents()[1]);
      expect($orange.find('.third')[0]).toBe($orange.contents()[1]);
      expect($pear.find('.third')[0]).toBe($pear.contents()[1]);
    });

    it('should maintain correct object state (Issue: #10)', () => {
      const $obj = $('<div></div>')
        .append('<div><div></div></div>')
        .children()
        .children()
        .parent();
      expect($obj).toHaveLength(1);
    });

    it('($(...)) : should remove from root element', () => {
      const $plum = $('<li class="plum">Plum</li>');
      const { parent } = $plum[0];
      expect(parent).toHaveProperty('type', 'root');

      $fruits.append($plum);
      expect($plum[0].parent?.type).not.toBe('root');
      expect(parent?.childNodes).not.toContain($plum[0]);
    });
  });

  describe('.prepend', () => {
    it('() : should do nothing', () => {
      expect($('#fruits').prepend()[0].tagName).toBe('ul');
    });

    it('(html) : should add element as first child', () => {
      $fruits.prepend('<li class="plum">Plum</li>');
      expect($fruits.children().eq(0).hasClass('plum')).toBe(true);
    });

    it('($(...)) : should add element as first child', () => {
      const $plum = $('<li class="plum">Plum</li>');
      $fruits.prepend($plum);
      expect($fruits.children().eq(0).hasClass('plum')).toBe(true);
    });

    it('($(...)) : should add style element as first child', () => {
      const $style = $('<style>.foo {}</style>');
      $fruits.prepend($style);
      const styleTag = $fruits.children().get(0);
      expect(styleTag?.tagName).toBe('style');
      expect(styleTag?.children[0]).toHaveProperty('data', '.foo {}');
    });

    it('($(...)) : should add script element as first child', () => {
      const $script = $('<script>var foo;</script>');
      $fruits.prepend($script);
      const scriptTag = $fruits.children().get(0);
      expect(scriptTag?.tagName).toBe('script');
      expect(scriptTag?.children[0]).toHaveProperty('data', 'var foo;');
    });

    it('(Node) : should add node as first child', () => {
      const plum = $('<li class="plum">Plum</li>')[0];
      $fruits.prepend(plum);
      expect($fruits.children().eq(0).hasClass('plum')).toBe(true);
    });

    it('(existing Node) : should remove existing nodes from previous locations', () => {
      const pear = $fruits.children()[2];

      expect($fruits.children()).toHaveLength(3);
      $fruits.prepend(pear);
      const $children = $fruits.children();

      expect($children).toHaveLength(3);
      expect($children[2]).not.toBe(pear);
      expect($children[0]).toBe(pear);
    });

    it('(existing Node) : should update original direct siblings', () => {
      $('.pear').prepend($('.orange'));
      expect($('.apple').next()[0]).toBe($('.pear')[0]);
      expect($('.pear').prev()[0]).toBe($('.apple')[0]);
    });

    it('(existing Node) : should clone all but the last occurrence', () => {
      const $originalApple = $('.apple');

      $('.orange, .pear').prepend($originalApple);

      const $apples = $('.apple');
      expect($apples).toHaveLength(2);
      expect($apples.eq(0).parent()[0]).toBe($('.orange')[0]);
      expect($apples.eq(1).parent()[0]).toBe($('.pear')[0]);
      expect($apples[1]).toBe($originalApple[0]);
    });

    it('(elem) : should handle if removed', () => {
      const $apple = $('.apple');

      $apple.remove();
      $fruits.prepend($apple);
      expect($fruits.children().eq(0).hasClass('apple')).toBe(true);
    });

    it('(Array) : should add all elements in the array as initial children', () => {
      const more = $(
        '<li class="plum">Plum</li><li class="grape">Grape</li>',
      ).get();
      $fruits.prepend(more);
      expect($fruits.children().eq(0).hasClass('plum')).toBe(true);
      expect($fruits.children().eq(1).hasClass('grape')).toBe(true);
    });

    it('(html, $(...), html) : should add multiple elements as first children', () => {
      const $plum = $('<li class="plum">Plum</li>');
      const grape = '<li class="grape">Grape</li>';
      $fruits.prepend($plum, grape);
      expect($fruits.children().eq(0).hasClass('plum')).toBe(true);
      expect($fruits.children().eq(1).hasClass('grape')).toBe(true);
    });

    it('(fn) : should invoke the callback with the correct arguments and context', () => {
      const args: [number, string][] = [];
      const thisValues: AnyNode[] = [];
      const $fruits = $('#fruits').children();

      $fruits.prepend(function (...myArgs) {
        args.push(myArgs);
        thisValues.push(this);
        return this;
      });

      expect(args).toStrictEqual([
        [0, 'Apple'],
        [1, 'Orange'],
        [2, 'Pear'],
      ]);
      expect(thisValues).toStrictEqual([$fruits[0], $fruits[1], $fruits[2]]);
    });

    it('(fn) : should add returned string as first child', () => {
      const $fruits = $('#fruits').children();

      $fruits.prepend(() => '<div class="first">');

      const $apple = $fruits.eq(0);
      const $orange = $fruits.eq(1);
      const $pear = $fruits.eq(2);

      expect($apple.find('.first')[0]).toBe($apple.contents()[0]);
      expect($orange.find('.first')[0]).toBe($orange.contents()[0]);
      expect($pear.find('.first')[0]).toBe($pear.contents()[0]);
    });

    it('(fn) : should add returned Cheerio object as first child', () => {
      const $fruits = $('#fruits').children();

      $fruits.prepend(() => $('<div class="second">'));

      const $apple = $fruits.eq(0);
      const $orange = $fruits.eq(1);
      const $pear = $fruits.eq(2);

      expect($apple.find('.second')[0]).toBe($apple.contents()[0]);
      expect($orange.find('.second')[0]).toBe($orange.contents()[0]);
      expect($pear.find('.second')[0]).toBe($pear.contents()[0]);
    });

    it('(fn) : should add returned Node as first child', () => {
      const $fruits = $('#fruits').children();

      $fruits.prepend(() => $('<div class="third">')[0]);

      const $apple = $fruits.eq(0);
      const $orange = $fruits.eq(1);
      const $pear = $fruits.eq(2);

      expect($apple.find('.third')[0]).toBe($apple.contents()[0]);
      expect($orange.find('.third')[0]).toBe($orange.contents()[0]);
      expect($pear.find('.third')[0]).toBe($pear.contents()[0]);
    });

    it('($(...)) : should remove from root element', () => {
      const $plum = $('<li class="plum">Plum</li>');
      const root = $plum[0].parent;
      expect(root?.type).toBe('root');

      $fruits.prepend($plum);
      expect($plum[0].parent?.type).not.toBe('root');
      expect(root?.childNodes).not.toContain($plum[0]);
    });
  });

  describe('.appendTo', () => {
    it('(html) : should add element as last child', () => {
      const $plum = $('<li class="plum">Plum</li>').appendTo(fruits);
      expect($plum.parent().children().eq(3).hasClass('plum')).toBe(true);
    });

    it('($(...)) : should add element as last child', () => {
      $('<li class="plum">Plum</li>').appendTo($fruits);
      expect($fruits.children().eq(3).hasClass('plum')).toBe(true);
    });

    it('(Node) : should add element as last child', () => {
      $('<li class="plum">Plum</li>').appendTo($fruits[0]);
      expect($fruits.children().eq(3).hasClass('plum')).toBe(true);
    });

    it('(selector) : should add element as last child', () => {
      $('<li class="plum">Plum</li>').appendTo('#fruits');
      expect($fruits.children().eq(3).hasClass('plum')).toBe(true);
    });

    it('(Array) : should add element as last child of all elements in the array', () => {
      const $multiple = $('<ul><li>Apple</li></ul><ul><li>Orange</li></ul>');
      $('<li class="plum">Plum</li>').appendTo($multiple.get());
      expect($multiple.first().children().eq(1).hasClass('plum')).toBe(true);
      expect($multiple.last().children().eq(1).hasClass('plum')).toBe(true);
    });
  });

  describe('.prependTo', () => {
    it('(html) : should add element as first child', () => {
      const $plum = $('<li class="plum">Plum</li>').prependTo(fruits);
      expect($plum.parent().children().eq(0).hasClass('plum')).toBe(true);
    });

    it('($(...)) : should add element as first child', () => {
      $('<li class="plum">Plum</li>').prependTo($fruits);
      expect($fruits.children().eq(0).hasClass('plum')).toBe(true);
    });

    it('(Node) : should add node as first child', () => {
      $('<li class="plum">Plum</li>').prependTo($fruits[0]);
      expect($fruits.children().eq(0).hasClass('plum')).toBe(true);
    });

    it('(selector) : should add element as first child', () => {
      $('<li class="plum">Plum</li>').prependTo('#fruits');
      expect($fruits.children().eq(0).hasClass('plum')).toBe(true);
    });

    it('(Array) : should add element as first child of all elements in the array', () => {
      const $multiple = $('<ul><li>Apple</li></ul><ul><li>Orange</li></ul>');
      $('<li class="plum">Plum</li>').prependTo($multiple.get());
      expect($multiple.first().children().eq(0).hasClass('plum')).toBe(true);
      expect($multiple.last().children().eq(0).hasClass('plum')).toBe(true);
    });
  });

  describe('.after', () => {
    it('() : should do nothing', () => {
      expect($fruits.after()[0].tagName).toBe('ul');
    });

    it('(html) : should add element as next sibling', () => {
      const grape = '<li class="grape">Grape</li>';
      $('.apple').after(grape);
      expect($('.apple').next().hasClass('grape')).toBe(true);
    });

    it('(Array) : should add all elements in the array as next sibling', () => {
      const more = $(
        '<li class="plum">Plum</li><li class="grape">Grape</li>',
      ).get();
      $('.apple').after(more);
      expect($fruits.children().eq(1).hasClass('plum')).toBe(true);
      expect($fruits.children().eq(2).hasClass('grape')).toBe(true);
    });

    it('($(...)) : should add element as next sibling', () => {
      const $plum = $('<li class="plum">Plum</li>');
      $('.apple').after($plum);
      expect($('.apple').next().hasClass('plum')).toBe(true);
    });

    it('(Node) : should add element as next sibling', () => {
      const plum = $('<li class="plum">Plum</li>')[0];
      $('.apple').after(plum);
      expect($('.apple').next().hasClass('plum')).toBe(true);
    });

    it('(existing Node) : should remove existing nodes from previous locations', () => {
      const pear = $fruits.children()[2];

      $('.apple').after(pear);

      const $children = $fruits.children();
      expect($children).toHaveLength(3);
      expect($children[1]).toBe(pear);
    });

    it('(existing Node) : should update original direct siblings', () => {
      $('.pear').after($('.orange'));
      expect($('.apple').next()[0]).toBe($('.pear')[0]);
      expect($('.pear').prev()[0]).toBe($('.apple')[0]);
    });

    it('(existing Node) : should clone all but the last occurrence', () => {
      const $originalApple = $('.apple');
      $('.orange, .pear').after($originalApple);

      expect($('.apple')).toHaveLength(2);
      expect($('.apple').eq(0).prev()[0]).toBe($('.orange')[0]);
      expect($('.apple').eq(0).next()[0]).toBe($('.pear')[0]);
      expect($('.apple').eq(1).prev()[0]).toBe($('.pear')[0]);
      expect($('.apple').eq(1).next()).toHaveLength(0);
      expect($('.apple')[0]).not.toStrictEqual($originalApple[0]);
      expect($('.apple')[1]).toStrictEqual($originalApple[0]);
    });

    it('(elem) : should handle if removed', () => {
      const $apple = $('.apple');
      const $plum = $('<li class="plum">Plum</li>');

      $apple.remove();
      $apple.after($plum);
      expect($plum.prev()).toHaveLength(0);
    });

    it('($(...), html) : should add multiple elements as next siblings', () => {
      const $plum = $('<li class="plum">Plum</li>');
      const grape = '<li class="grape">Grape</li>';
      $('.apple').after($plum, grape);
      expect($('.apple').next().hasClass('plum')).toBe(true);
      expect($('.plum').next().hasClass('grape')).toBe(true);
    });

    it('(fn) : should invoke the callback with the correct arguments and context', () => {
      const args: [number, string][] = [];
      const thisValues: AnyNode[] = [];
      const $fruits = $('#fruits').children();

      $fruits.after(function (...myArgs) {
        args.push(myArgs);
        thisValues.push(this);
        return this;
      });

      expect(args).toStrictEqual([
        [0, 'Apple'],
        [1, 'Orange'],
        [2, 'Pear'],
      ]);
      expect(thisValues).toStrictEqual([$fruits[0], $fruits[1], $fruits[2]]);
    });

    it('(fn) : should add returned string as next sibling', () => {
      const $fruits = $('#fruits').children();

      $fruits.after(() => '<li class="first">');

      expect($('.first')[0]).toBe($('#fruits').contents()[1]);
      expect($('.first')[1]).toBe($('#fruits').contents()[3]);
      expect($('.first')[2]).toBe($('#fruits').contents()[5]);
    });

    it('(fn) : should add returned Cheerio object as next sibling', () => {
      const $fruits = $('#fruits').children();

      $fruits.after(() => $('<li class="second">'));

      expect($('.second')[0]).toBe($('#fruits').contents()[1]);
      expect($('.second')[1]).toBe($('#fruits').contents()[3]);
      expect($('.second')[2]).toBe($('#fruits').contents()[5]);
    });

    it('(fn) : should add returned element as next sibling', () => {
      const $fruits = $('#fruits').children();

      $fruits.after(() => $('<li class="third">')[0]);

      expect($('.third')[0]).toBe($('#fruits').contents()[1]);
      expect($('.third')[1]).toBe($('#fruits').contents()[3]);
      expect($('.third')[2]).toBe($('#fruits').contents()[5]);
    });

    it('(fn) : should support text nodes', () => {
      const $text = load(mixedText);

      $text($text('body')[0].children).after(
        (_, content) => `<c>${content}added</c>`,
      );

      expect($text('body').html()).toBe(
        '<a>1</a><c>1added</c>TEXT<b>2</b><c>2added</c>',
      );
    });

    it('($(...)) : should remove from root element', () => {
      const $plum = $('<li class="plum">Plum</li>');
      const root = $plum[0].parent;
      expect(root?.type).toBe('root');

      $fruits.after($plum);
      expect($plum[0].parent?.type).not.toBe('root');
      expect(root?.childNodes).not.toContain($plum[0]);
    });
  });

  describe('.insertAfter', () => {
    it('(selector) : should create element and add as next sibling', () => {
      const grape = $('<li class="grape">Grape</li>');
      grape.insertAfter('.apple');
      expect($('.apple').next().hasClass('grape')).toBe(true);
    });

    it('(selector) : should create element and add as next sibling of multiple elements', () => {
      const grape = $('<li class="grape">Grape</li>');
      grape.insertAfter('.apple, .pear');
      expect($('.apple').next().hasClass('grape')).toBe(true);
      expect($('.pear').next().hasClass('grape')).toBe(true);
    });

    it('($(...)) : should create element and add as next sibling', () => {
      const grape = $('<li class="grape">Grape</li>');
      grape.insertAfter($('.apple'));
      expect($('.apple').next().hasClass('grape')).toBe(true);
    });

    it('($(...)) : should create element and add as next sibling of multiple elements', () => {
      const grape = $('<li class="grape">Grape</li>');
      grape.insertAfter($('.apple, .pear'));
      expect($('.apple').next().hasClass('grape')).toBe(true);
      expect($('.pear').next().hasClass('grape')).toBe(true);
    });

    it('($(...)) : should create all elements in the array and add as next siblings', () => {
      const more = $('<li class="plum">Plum</li><li class="grape">Grape</li>');
      more.insertAfter($('.apple'));
      expect($fruits.children().eq(0).hasClass('apple')).toBe(true);
      expect($fruits.children().eq(1).hasClass('plum')).toBe(true);
      expect($fruits.children().eq(2).hasClass('grape')).toBe(true);
    });

    it('(existing Node) : should remove existing nodes from previous locations', () => {
      $('.orange').insertAfter('.pear');
      expect($fruits.children().eq(1).hasClass('orange')).toBe(false);
      expect($fruits.children()).toHaveProperty('length', 3);
      expect($('.orange')).toHaveProperty('length', 1);
    });

    it('(existing Node) : should update original direct siblings', () => {
      $('.orange').insertAfter('.pear');
      expect($('.apple').next().hasClass('pear')).toBe(true);
      expect($('.pear').prev().hasClass('apple')).toBe(true);
      expect($('.pear').next().hasClass('orange')).toBe(true);
      expect($('.orange').next()).toHaveLength(0);
    });

    it('(existing Node) : should update original direct siblings of multiple elements', () => {
      $('.apple').insertAfter('.orange, .pear');
      expect($('.orange').prev()).toHaveLength(0);
      expect($('.orange').next().hasClass('apple')).toBe(true);
      expect($('.pear').next().hasClass('apple')).toBe(true);
      expect($('.pear').prev().hasClass('apple')).toBe(true);
      expect($fruits.children()).toHaveProperty('length', 4);
      const apples = $('.apple');
      expect(apples).toHaveProperty('length', 2);
      expect(apples.eq(0).prev().hasClass('orange')).toBe(true);
      expect(apples.eq(1).prev().hasClass('pear')).toBe(true);
    });

    it('(elem) : should handle if removed', () => {
      const $apple = $('.apple');
      const $plum = $('<li class="plum">Plum</li>');
      $apple.remove();
      $plum.insertAfter($apple);
      expect($plum.prev()).toHaveLength(0);
    });

    it('(single) should return the new element for chaining', () => {
      const $grape = $('<li class="grape">Grape</li>').insertAfter('.apple');
      expect($grape.cheerio).toBe('[cheerio object]');
      expect($grape.each).toBeTypeOf('function');
      expect($grape).toHaveProperty('length', 1);
      expect($grape.hasClass('grape')).toBe(true);
    });

    it('(single) should return the new elements for chaining', () => {
      const $purple = $(
        '<li class="grape">Grape</li><li class="plum">Plum</li>',
      ).insertAfter('.apple');
      expect($purple.cheerio).toBe('[cheerio object]');
      expect($purple.each).toBeTypeOf('function');
      expect($purple).toHaveProperty('length', 2);
      expect($purple.eq(0).hasClass('grape')).toBe(true);
      expect($purple.eq(1).hasClass('plum')).toBe(true);
    });

    it('(multiple) should return the new elements for chaining', () => {
      const $purple = $(
        '<li class="grape">Grape</li><li class="plum">Plum</li>',
      ).insertAfter('.apple, .pear');
      expect($purple.cheerio).toBe('[cheerio object]');
      expect($purple.each).toBeTypeOf('function');
      expect($purple).toHaveProperty('length', 4);
      expect($purple.eq(0).hasClass('grape')).toBe(true);
      expect($purple.eq(1).hasClass('plum')).toBe(true);
      expect($purple.eq(2).hasClass('grape')).toBe(true);
      expect($purple.eq(3).hasClass('plum')).toBe(true);
    });

    it('(single) should return the existing element for chaining', () => {
      const $pear = $('.pear').insertAfter('.apple');
      expect($pear.cheerio).toBe('[cheerio object]');
      expect($pear.each).toBeTypeOf('function');
      expect($pear).toHaveProperty('length', 1);
      expect($pear.hasClass('pear')).toBe(true);
    });

    it('(single) should return the existing elements for chaining', () => {
      const $things = $('.orange, .apple').insertAfter('.pear');
      expect($things.cheerio).toBe('[cheerio object]');
      expect($things.each).toBeTypeOf('function');
      expect($things).toHaveProperty('length', 2);
      expect($things.eq(0).hasClass('apple')).toBe(true);
      expect($things.eq(1).hasClass('orange')).toBe(true);
    });

    it('(multiple) should return the existing elements for chaining', () => {
      $('<li class="grape">Grape</li>').insertAfter('.apple');
      const $things = $('.orange, .apple').insertAfter('.pear, .grape');
      expect($things.cheerio).toBe('[cheerio object]');
      expect($things.each).toBeTypeOf('function');
      expect($things).toHaveProperty('length', 4);
      expect($things.eq(0).hasClass('apple')).toBe(true);
      expect($things.eq(1).hasClass('orange')).toBe(true);
      expect($things.eq(2).hasClass('apple')).toBe(true);
      expect($things.eq(3).hasClass('orange')).toBe(true);
    });
  });

  describe('.before', () => {
    it('() : should do nothing', () => {
      expect($('#fruits').before()[0].tagName).toBe('ul');
    });

    it('(html) : should add element as previous sibling', () => {
      const grape = '<li class="grape">Grape</li>';
      $('.apple').before(grape);
      expect($('.apple').prev().hasClass('grape')).toBe(true);
    });

    it('($(...)) : should add element as previous sibling', () => {
      const $plum = $('<li class="plum">Plum</li>');
      $('.apple').before($plum);
      expect($('.apple').prev().hasClass('plum')).toBe(true);
    });

    it('(Node) : should add element as previous sibling', () => {
      const plum = $('<li class="plum">Plum</li>')[0];
      $('.apple').before(plum);
      expect($('.apple').prev().hasClass('plum')).toBe(true);
    });

    it('(existing Node) : should remove existing nodes from previous locations', () => {
      const pear = $fruits.children()[2];

      $('.apple').before(pear);

      const $children = $fruits.children();
      expect($children).toHaveLength(3);
      expect($children[0]).toBe(pear);
    });

    it('(existing Node) : should update original direct siblings', () => {
      $('.apple').before($('.orange'));
      expect($('.apple').next()[0]).toBe($('.pear')[0]);
      expect($('.pear').prev()[0]).toBe($('.apple')[0]);
    });

    it('(existing Node) : should clone all but the last occurrence', () => {
      const $originalPear = $('.pear');
      $('.apple, .orange').before($originalPear);

      expect($('.pear')).toHaveLength(2);
      expect($('.pear').eq(0).prev()).toHaveLength(0);
      expect($('.pear').eq(0).next()[0]).toBe($('.apple')[0]);
      expect($('.pear').eq(1).prev()[0]).toBe($('.apple')[0]);
      expect($('.pear').eq(1).next()[0]).toBe($('.orange')[0]);
      expect($('.pear')[0]).not.toStrictEqual($originalPear[0]);
      expect($('.pear')[1]).toStrictEqual($originalPear[0]);
    });

    it('(elem) : should handle if removed', () => {
      const $apple = $('.apple');
      const $plum = $('<li class="plum">Plum</li>');

      $apple.remove();
      $apple.before($plum);
      expect($plum.next()).toHaveLength(0);
    });

    it('(Array) : should add all elements in the array as previous sibling', () => {
      const more = $(
        '<li class="plum">Plum</li><li class="grape">Grape</li>',
      ).get();
      $('.apple').before(more);
      expect($fruits.children().eq(0).hasClass('plum')).toBe(true);
      expect($fruits.children().eq(1).hasClass('grape')).toBe(true);
    });

    it('($(...), html) : should add multiple elements as previous siblings', () => {
      const $plum = $('<li class="plum">Plum</li>');
      const grape = '<li class="grape">Grape</li>';
      $('.apple').before($plum, grape);
      expect($('.apple').prev().hasClass('grape')).toBe(true);
      expect($('.grape').prev().hasClass('plum')).toBe(true);
    });

    it('(fn) : should invoke the callback with the correct arguments and context', () => {
      const args: [number, string][] = [];
      const thisValues: AnyNode[] = [];
      const $fruits = $('#fruits').children();

      $fruits.before(function (...myArgs) {
        args.push(myArgs);
        thisValues.push(this);
        return this;
      });

      expect(args).toStrictEqual([
        [0, 'Apple'],
        [1, 'Orange'],
        [2, 'Pear'],
      ]);
      expect(thisValues).toStrictEqual([$fruits[0], $fruits[1], $fruits[2]]);
    });

    it('(fn) : should add returned string as previous sibling', () => {
      const $fruits = $('#fruits').children();

      $fruits.before(() => '<li class="first">');

      expect($('.first')[0]).toBe($('#fruits').contents()[0]);
      expect($('.first')[1]).toBe($('#fruits').contents()[2]);
      expect($('.first')[2]).toBe($('#fruits').contents()[4]);
    });

    it('(fn) : should add returned Cheerio object as previous sibling', () => {
      const $fruits = $('#fruits').children();

      $fruits.before(() => $('<li class="second">'));

      expect($('.second')[0]).toBe($('#fruits').contents()[0]);
      expect($('.second')[1]).toBe($('#fruits').contents()[2]);
      expect($('.second')[2]).toBe($('#fruits').contents()[4]);
    });

    it('(fn) : should add returned Node as previous sibling', () => {
      const $fruits = $('#fruits').children();

      $fruits.before(() => $('<li class="third">')[0]);

      expect($('.third')[0]).toBe($('#fruits').contents()[0]);
      expect($('.third')[1]).toBe($('#fruits').contents()[2]);
      expect($('.third')[2]).toBe($('#fruits').contents()[4]);
    });

    it('(fn) : should support text nodes', () => {
      const $text = load(mixedText);

      $text($text('body')[0].children).before(
        (_, content) => `<c>${content}added</c>`,
      );

      expect($text('body').html()).toBe(
        '<c>1added</c><a>1</a>TEXT<c>2added</c><b>2</b>',
      );
    });

    it('($(...)) : should remove from root element', () => {
      const $plum = $('<li class="plum">Plum</li>');
      const root = $plum[0].parent;
      expect(root?.type).toBe('root');

      $fruits.before($plum);
      expect($plum[0].parent?.type).not.toBe('root');
      expect(root?.childNodes).not.toContain($plum[0]);
    });
  });

  describe('.insertBefore', () => {
    it('(selector) : should create element and add as prev sibling', () => {
      const grape = $('<li class="grape">Grape</li>');
      grape.insertBefore('.apple');
      expect($('.apple').prev().hasClass('grape')).toBe(true);
    });

    it('(selector) : should create element and add as prev sibling of multiple elements', () => {
      const grape = $('<li class="grape">Grape</li>');
      grape.insertBefore('.apple, .pear');
      expect($('.apple').prev().hasClass('grape')).toBe(true);
      expect($('.pear').prev().hasClass('grape')).toBe(true);
    });

    it('($(...)) : should create element and add as prev sibling', () => {
      const grape = $('<li class="grape">Grape</li>');
      grape.insertBefore($('.apple'));
      expect($('.apple').prev().hasClass('grape')).toBe(true);
    });

    it('($(...)) : should create element and add as next sibling of multiple elements', () => {
      const grape = $('<li class="grape">Grape</li>');
      grape.insertBefore($('.apple, .pear'));
      expect($('.apple').prev().hasClass('grape')).toBe(true);
      expect($('.pear').prev().hasClass('grape')).toBe(true);
    });

    it('($(...)) : should create all elements in the array and add as prev siblings', () => {
      const more = $('<li class="plum">Plum</li><li class="grape">Grape</li>');
      more.insertBefore($('.apple'));
      expect($fruits.children().eq(0).hasClass('plum')).toBe(true);
      expect($fruits.children().eq(1).hasClass('grape')).toBe(true);
      expect($fruits.children().eq(2).hasClass('apple')).toBe(true);
    });

    it('(existing Node) : should remove existing nodes from previous locations', () => {
      $('.pear').insertBefore('.apple');
      expect($fruits.children().eq(2).hasClass('pear')).toBe(false);
      expect($fruits.children()).toHaveProperty('length', 3);
      expect($('.pear')).toHaveProperty('length', 1);
    });

    it('(existing Node) : should update original direct siblings', () => {
      $('.pear').insertBefore('.apple');
      expect($('.apple').prev().hasClass('pear')).toBe(true);
      expect($('.apple').next().hasClass('orange')).toBe(true);
      expect($('.pear').next().hasClass('apple')).toBe(true);
      expect($('.pear').prev()).toHaveLength(0);
    });

    it('(existing Node) : should update original direct siblings of multiple elements', () => {
      $('.pear').insertBefore('.apple, .orange');
      expect($('.apple').prev().hasClass('pear')).toBe(true);
      expect($('.apple').next().hasClass('pear')).toBe(true);
      expect($('.orange').prev().hasClass('pear')).toBe(true);
      expect($('.orange').next()).toHaveLength(0);
      expect($fruits.children()).toHaveProperty('length', 4);
      const pears = $('.pear');
      expect(pears).toHaveProperty('length', 2);
      expect(pears.eq(0).next().hasClass('apple')).toBe(true);
      expect(pears.eq(1).next().hasClass('orange')).toBe(true);
    });

    it('(elem) : should handle if removed', () => {
      const $apple = $('.apple');
      const $plum = $('<li class="plum">Plum</li>');

      $apple.remove();
      $plum.insertBefore($apple);
      expect($plum.next()).toHaveLength(0);
    });

    it('(single) should return the new element for chaining', () => {
      const $grape = $('<li class="grape">Grape</li>').insertBefore('.apple');
      expect($grape.cheerio).toBe('[cheerio object]');
      expect($grape.each).toBeTypeOf('function');
      expect($grape).toHaveProperty('length', 1);
      expect($grape.hasClass('grape')).toBe(true);
    });

    it('(single) should return the new elements for chaining', () => {
      const $purple = $(
        '<li class="grape">Grape</li><li class="plum">Plum</li>',
      ).insertBefore('.apple');
      expect($purple.cheerio).toBe('[cheerio object]');
      expect($purple.each).toBeTypeOf('function');
      expect($purple).toHaveProperty('length', 2);
      expect($purple.eq(0).hasClass('grape')).toBe(true);
      expect($purple.eq(1).hasClass('plum')).toBe(true);
    });

    it('(multiple) should return the new elements for chaining', () => {
      const $purple = $(
        '<li class="grape">Grape</li><li class="plum">Plum</li>',
      ).insertBefore('.apple, .pear');
      expect($purple.cheerio).toBe('[cheerio object]');
      expect($purple.each).toBeTypeOf('function');
      expect($purple).toHaveProperty('length', 4);
      expect($purple.eq(0).hasClass('grape')).toBe(true);
      expect($purple.eq(1).hasClass('plum')).toBe(true);
      expect($purple.eq(2).hasClass('grape')).toBe(true);
      expect($purple.eq(3).hasClass('plum')).toBe(true);
    });

    it('(single) should return the existing element for chaining', () => {
      const $orange = $('.orange').insertBefore('.apple');
      expect($orange.cheerio).toBe('[cheerio object]');
      expect($orange.each).toBeTypeOf('function');
      expect($orange).toHaveProperty('length', 1);
      expect($orange.hasClass('orange')).toBe(true);
    });

    it('(single) should return the existing elements for chaining', () => {
      const $things = $('.orange, .pear').insertBefore('.apple');
      expect($things.cheerio).toBe('[cheerio object]');
      expect($things.each).toBeTypeOf('function');
      expect($things).toHaveProperty('length', 2);
      expect($things.eq(0).hasClass('orange')).toBe(true);
      expect($things.eq(1).hasClass('pear')).toBe(true);
    });

    it('(multiple) should return the existing elements for chaining', () => {
      $('<li class="grape">Grape</li>').insertBefore('.apple');
      const $things = $('.orange, .apple').insertBefore('.pear, .grape');
      expect($things.cheerio).toBe('[cheerio object]');
      expect($things.each).toBeTypeOf('function');
      expect($things).toHaveProperty('length', 4);
      expect($things.eq(0).hasClass('apple')).toBe(true);
      expect($things.eq(1).hasClass('orange')).toBe(true);
      expect($things.eq(2).hasClass('apple')).toBe(true);
      expect($things.eq(3).hasClass('orange')).toBe(true);
    });
  });

  describe('.remove', () => {
    it('() : should remove selected elements', () => {
      $('.apple').remove();
      expect($fruits.find('.apple')).toHaveLength(0);
    });

    it('() : should be reentrant', () => {
      const $apple = $('.apple');
      $apple.remove();
      $apple.remove();
      expect($fruits.find('.apple')).toHaveLength(0);
    });

    it('(selector) : should remove matching selected elements', () => {
      $('li').remove('.apple');
      expect($fruits.find('.apple')).toHaveLength(0);
    });

    it('($(...)) : should remove from root element', () => {
      const $plum = $('<li class="plum">Plum</li>');
      const root = $plum[0].parent;
      expect(root?.type).toBe('root');

      $plum.remove();
      expect($plum[0].parent).toBeNull();
      expect(root?.childNodes).not.toContain($plum[0]);
    });
  });

  describe('.replaceWith', () => {
    it('(elem) : should replace one <li> tag with another', () => {
      const $plum = $('<li class="plum">Plum</li>');
      $('.orange').replaceWith($plum);
      expect($('.apple').next().hasClass('plum')).toBe(true);
      expect($('.apple').next().html()).toBe('Plum');
      expect($('.pear').prev().hasClass('plum')).toBe(true);
      expect($('.pear').prev().html()).toBe('Plum');
    });

    it('(Array) : should replace one <li> tag with the elements in the array', () => {
      const more = $(
        '<li class="plum">Plum</li><li class="grape">Grape</li>',
      ).get();
      $('.orange').replaceWith(more);

      expect($fruits.children().eq(1).hasClass('plum')).toBe(true);
      expect($fruits.children().eq(2).hasClass('grape')).toBe(true);
      expect($('.apple').next().hasClass('plum')).toBe(true);
      expect($('.pear').prev().hasClass('grape')).toBe(true);
      expect($fruits.children()).toHaveLength(4);
    });

    it('(Node) : should replace the selected element with given node', () => {
      const $src = $('<h2>hi <span>there</span></h2>');
      const $new = $('<ul></ul>');
      const $replaced = $src.find('span').replaceWith($new[0]);
      expect($new[0].parentNode).toBe($src[0]);
      expect($replaced[0].parentNode).toBeNull();
      expect($.html($src)).toBe('<h2>hi <ul></ul></h2>');
    });

    it('(existing element) : should remove element from its previous location', () => {
      $('.pear').replaceWith($('.apple'));
      expect($fruits.children()).toHaveLength(2);
      expect($fruits.children()[0]).toBe($('.orange')[0]);
      expect($fruits.children()[1]).toBe($('.apple')[0]);
    });

    it('(elem) : should NOP if removed', () => {
      const $pear = $('.pear');
      const $plum = $('<li class="plum">Plum</li>');

      $pear.remove();
      $pear.replaceWith($plum);
      expect($('.orange').next().hasClass('plum')).toBe(false);
    });

    it('(elem) : should replace the single selected element with given element', () => {
      const $src = $('<h2>hi <span>there</span></h2>');
      const $new = $('<div>here</div>');
      const $replaced = $src.find('span').replaceWith($new);
      expect($new[0].parentNode).toBe($src[0]);
      expect($replaced[0].parentNode).toBeNull();
      expect($.html($src)).toBe('<h2>hi <div>here</div></h2>');
    });

    it('(self) : should be replaced after replacing it with itself', () => {
      const $a = load('<a>foo</a>', null, false);
      const replacement = '<a>bar</a>';
      $a('a').replaceWith((_, el: AnyNode) => el);
      $a('a').replaceWith(replacement);
      expect($a.html()).toBe(replacement);
    });

    it('(str) : should accept strings', () => {
      const $src = $('<h2>hi <span>there</span></h2>');
      const newStr = '<div>here</div>';
      const $replaced = $src.find('span').replaceWith(newStr);
      expect($replaced[0].parentNode).toBeNull();
      expect($.html($src)).toBe('<h2>hi <div>here</div></h2>');
    });

    it('(str) : should replace all selected elements', () => {
      const $src = $('<b>a<br>b<br>c<br>d</b>');
      const $replaced = $src.find('br').replaceWith(' ');
      expect($replaced[0].parentNode).toBeNull();
      expect($.html($src)).toBe('<b>a b c d</b>');
    });

    it('(fn) : should invoke the callback with the correct argument and context', () => {
      const origChildren = $fruits.children().get();
      const args: [number, AnyNode][] = [];
      const thisValues: AnyNode[] = [];

      $fruits.children().replaceWith(function (...myArgs) {
        args.push(myArgs);
        thisValues.push(this);
        return '<li class="first">';
      });

      expect(args).toStrictEqual([
        [0, origChildren[0]],
        [1, origChildren[1]],
        [2, origChildren[2]],
      ]);
      expect(thisValues).toStrictEqual([
        origChildren[0],
        origChildren[1],
        origChildren[2],
      ]);
    });

    it('(fn) : should replace the selected element with the returned string', () => {
      $fruits.children().replaceWith(() => '<li class="first">');

      expect($fruits.find('.first')).toHaveLength(3);
    });

    it('(fn) : should replace the selected element with the returned Cheerio object', () => {
      $fruits.children().replaceWith(() => $('<li class="second">'));

      expect($fruits.find('.second')).toHaveLength(3);
    });

    it('(fn) : should replace the selected element with the returned node', () => {
      $fruits.children().replaceWith(() => $('<li class="third">')[0]);

      expect($fruits.find('.third')).toHaveLength(3);
    });

    it('($(...)) : should remove from root element', () => {
      const $plum = $('<li class="plum">Plum</li>');
      const root = $plum[0].parent;
      expect(root?.type).toBe('root');

      $fruits.children().replaceWith($plum);
      expect($plum[0].parent?.type).not.toBe('root');
      expect(root?.childNodes).not.toContain($plum[0]);
    });
  });

  describe('.empty', () => {
    it('() : should remove all children from selected elements', () => {
      expect($fruits.children()).toHaveLength(3);

      $fruits.empty();
      expect($fruits.children()).toHaveLength(0);
    });

    it('() : should allow element reinsertion', () => {
      const $children = $fruits.children();

      $fruits.empty();
      expect($fruits.children()).toHaveLength(0);
      expect($children).toHaveLength(3);

      $fruits.append($('<div></div><div></div>'));
      const $remove = $fruits.children().eq(0);

      $remove.replaceWith($children);
      expect($fruits.children()).toHaveLength(4);
    });

    it("() : should destroy children's references to the parent", () => {
      const $children = $fruits.children();

      $fruits.empty();

      expect($children.eq(0).parent()).toHaveLength(0);
      expect($children.eq(0).next()).toHaveLength(0);
      expect($children.eq(0).prev()).toHaveLength(0);
      expect($children.eq(1).parent()).toHaveLength(0);
      expect($children.eq(1).next()).toHaveLength(0);
      expect($children.eq(1).prev()).toHaveLength(0);
      expect($children.eq(2).parent()).toHaveLength(0);
      expect($children.eq(2).next()).toHaveLength(0);
      expect($children.eq(2).prev()).toHaveLength(0);
    });

    it('() : should skip text nodes', () => {
      const $text = load(mixedText);
      const $body = $text($text('body')[0].children);

      $body.empty();

      expect($text('body').html()).toBe('<a></a>TEXT<b></b>');
    });

    it('() : should skip comment nodes', () => {
      const $comment = load('<a>1</a><!--Comment-->TEXT<b>2</b>');
      const $body = $comment($comment('body')[0].children);

      $body.empty();

      expect($comment('body').html()).toBe('<a></a><!--Comment-->TEXT<b></b>');
    });
  });

  describe('.html', () => {
    it('should preserve template contents when reading innerHTML', () => {
      const contents = '<b>first</b><!--between--><i>last</i>';
      const markup = `<template>${contents}</template>`;
      const doc = load(markup, {}, false);

      expect(doc('template').html()).toBe(contents);
      expect(doc.html()).toBe(markup);
    });

    it('should replace the contents of a template without removing its fragment', () => {
      const doc = load('<template><b>old</b></template>', {}, false);
      const template = doc('template');
      const fragment = template.contents()[0];
      const contents = '<span>new</span><!--between--><i>last</i>';

      template.html(contents);

      expect(doc.html()).toBe(`<template>${contents}</template>`);
      expect(template.contents()[0]).toBe(fragment);
      expect(doc('span')[0].parent).toBe(fragment);
      expect(template.html()).toBe(contents);
    });

    it('should serialize cloned template contents in each target', () => {
      const contents = '<b>one</b><i>two</i>';
      const markup = `<template>${contents}</template>`;
      const doc = load(
        `${markup}<template></template><template></template>`,
        {},
        false,
      );
      const templates = doc('template');

      const cloned = templates.first().contents().clone();
      templates.slice(1).html(cloned);
      templates.last().html(cloned);

      expect(doc.html()).toBe(markup.repeat(3));
      doc('b').last().text('changed');
      expect(templates.last().html()).toBe('<b>changed</b><i>two</i>');
      expect(templates.first().html()).toBe(contents);
      expect(templates.eq(1).html()).toBe(contents);
    });

    it.each([
      ['<b>one</b>', ''],
      ['', '<i>two</i>'],
      ['<b>one</b>', '<i>two</i>'],
    ])('should serialize cloned fragments in order: %s and %s', (a, b) => {
      const doc = load(
        `<template>${a}</template><template>${b}</template>`,
        {},
        false,
      );
      const templates = doc('template');

      templates.last().html(templates.contents().clone());

      expect(doc.html()).toBe(
        `<template>${a}</template><template>${a}${b}</template>`,
      );
    });

    it('should keep ordinary nodes between template fragments when moving contents', () => {
      const doc = load(
        '<template><b>A</b></template><div>text<i>B</i></div><template>C</template>',
        {},
        false,
      );
      const targets = doc.root().children();
      const contents = '<b>A</b>text<i>B</i>C';
      const original = doc('i')[0];

      targets.html(targets.contents());

      expect(doc.html()).toBe(
        `<template>${contents}</template><div>${contents}</div><template>${contents}</template>`,
      );
      expect(doc('i').last()[0]).toBe(original);
      expect(original.parent).toBe(targets.last().contents()[0]);
    });

    it('should insert a fragment child only once when also selected explicitly', () => {
      const doc = load(
        '<template><b>x</b><b>x</b></template><div></div><div></div>',
        {},
        false,
      );
      const children = doc('b');
      const source = doc('template').contents().add(children.first());
      const targets = doc('div');

      targets.html(source);

      for (const target of targets) {
        const result = doc(target).children();
        expect(result).toHaveLength(2);
        expect(result[0]).not.toBe(result[1]);
        expect(result[0].prev).toBeNull();
        expect(result[0].next).toBe(result[1]);
        expect(result[1].prev).toBe(result[0]);
        expect(result[1].next).toBeNull();
      }
      expect(targets.last().children()[0]).toBe(children[0]);
      expect(targets.last().children()[1]).toBe(children[1]);
    });

    it('should keep an external root reusable across template writes', () => {
      const markup = '<b>one</b><i>two</i>';
      const source = load(markup, {}, false);
      const doc = load('<template></template><div></div>', {}, false);
      const root = source.root();
      const original = source('b')[0];
      const targets = doc.root().children();

      for (const input of [root, root, root.add(source('b'))]) {
        targets.html(input);
        expect(doc.html()).toBe(
          `<template>${markup}</template><div>${markup}</div>`,
        );
        expect(source.html()).toBe(markup);
        expect(original.parent).toBe(root[0]);
        expect(doc('b').last()[0]).not.toBe(original);
      }
    });

    it('should skip moving a root into its own template', () => {
      const markup = '<template><b>old</b></template>';
      const doc = load(markup, {}, false);

      doc.root().contents().html(doc.root());

      expect(doc.html()).toBe(markup);
    });

    it('should keep the source document when writing to a detached template', () => {
      const doc = load('<b>one</b>', {}, false);
      const detached: Cheerio<AnyNode> = doc('<template></template>');

      detached.html(doc.root());

      expect(doc.html()).toBe('<b>one</b>');
      expect(detached.toString()).toBe('<template><b>one</b></template>');
    });

    it('should copy document children without parent links', () => {
      const child = new Element('b', {}, []);
      const source = load(new Document([child]));
      const doc = load('<template></template>', {}, false);

      doc.root().contents().html(source.root());

      expect(doc.html()).toBe('<template><b></b></template>');
      expect(doc('b')[0]).not.toBe(child);
      expect(child.parent).toBeNull();
    });

    it('should recognize a target wrapped by another loader', () => {
      const markup = '<template><b>old</b></template>';
      const doc = load(markup, {}, false);
      const other = load('', {}, false);
      const target: Cheerio<AnyNode> = other(doc('template')[0]);

      target.html(doc.root());

      expect(doc.html()).toBe(markup);
    });

    it('should check containment before earlier targets detach later ones', () => {
      const markup = '<template><template><b>x</b></template></template>';
      const doc = load(markup, {}, false);
      const targets: Cheerio<AnyNode> = doc('template');

      targets.html(doc.root());

      expect(doc.html()).toBe(`<template>${markup}</template>`);
    });

    it('should not move an ancestor into a target detached by an earlier write', () => {
      const markup = '<div><div><b>x</b></div></div>';
      const doc = load(markup, {}, false);
      const targets = doc('div');

      targets.html(targets.first());

      expect(doc.html()).toBe(`<div>${markup}</div>`);
      expect(targets.last().html()).toBe('<b>x</b>');
    });

    it('should keep XML and slim template elements on the ordinary setter path', () => {
      for (const doc of [
        load('<template></template>', { xml: true }, false),
        loadSlim('<template></template>', {}, false),
      ]) {
        const source = load('<b>one</b>', {}, false);
        const target: Cheerio<AnyNode> = doc('template');

        target.html(source.root());
        expect(target.contents()[0]).toBe(source.root()[0]);
        target.html('new');

        expect(doc.html()).toBe('<template>new</template>');
        expect(source.html()).toBe('<b>one</b>');
      }
    });

    it('should skip self-assignment on a constructed template', () => {
      const doc = load('', {}, false);
      const fragment = new Document([]);
      const target = doc(new Element('template', {}, [fragment]));

      target.html(target);

      expect(target[0].children[0]).toBe(fragment);
      expect(fragment.children).toHaveLength(0);
    });

    it('should skip a template inside the supplied root without copying it', () => {
      const doc = load('<template><b>old</b></template>', {}, false);
      const original = doc('b')[0];
      Object.defineProperty(original, 'attribs', {
        get() {
          throw new Error('copy');
        },
      });

      const target: Cheerio<AnyNode> = doc('template');
      target.html(doc.root());

      expect(doc('b')[0]).toBe(original);
    });

    it('should keep a document root reusable when it has a parent', () => {
      const source = load('<b>one</b>', {}, false);
      const other = load('<i>two</i>', {}, false);
      const joined = load([source.root()[0], other.root()[0]]);
      const doc = load('<template></template>', {}, false);
      const target: Cheerio<AnyNode> = doc('template');

      target.html(source.root()).html(source.root());

      expect(doc.html()).toBe('<template><b>one</b></template>');
      expect(joined.html()).toBe('<b>one</b><i>two</i>');
    });

    it('should leave a template intact when given its own contents', () => {
      const markup = '<template><b>old</b></template>';
      const doc = load(markup, {}, false);
      const template = doc('template');

      template.html(template.contents());

      expect(doc.html()).toBe(markup);
    });

    it.each([
      ['div', 'template'],
      ['template', 'div'],
    ])(
      'should copy template contents to a %s and move them to a %s',
      (a, b) => {
        const contents = '<b>first</b><i>last</i>';
        const doc = load(
          `<template>${contents}</template><${a}></${a}><${b}></${b}>`,
          {},
          false,
        );
        const source = doc('template').first();
        const original = doc('b')[0];

        doc.root().children().slice(1).html(source.contents());

        expect(doc.html()).toBe(
          `<template></template><${a}>${contents}</${a}><${b}>${contents}</${b}>`,
        );
        expect(doc('b').last()[0]).toBe(original);
      },
    );

    it('() : should get the innerHTML for an element', () => {
      expect($fruits.html()).toBe(
        [
          '<li class="apple">Apple</li>',
          '<li class="orange">Orange</li>',
          '<li class="pear">Pear</li>',
        ].join(''),
      );
    });

    it('() : should get innerHTML even if its just text', () => {
      expect($('.pear', '<li class="pear">Pear</li>').html()).toBe('Pear');
    });

    it('() : should return empty string if nothing inside', () => {
      expect($('li', '<li></li>').html()).toBe('');
    });

    it('(html) : should set the html for its children', () => {
      $fruits.html('<li class="durian">Durian</li>');
      const html = $fruits.html();
      expect(html).toBe('<li class="durian">Durian</li>');
    });

    it('(html) : should add new elements for each element in selection', () => {
      const $fruits = $('li');
      $fruits.html('<li class="durian">Durian</li>');
      let tested = 0;
      $fruits.each(function () {
        expect($(this).children().parent().get(0)).toBe(this);
        tested++;
      });
      expect(tested).toBe(3);
    });

    it('(Cheerio object) : should copy the content for each element in selection', () => {
      const $fruits = $('li');
      const $durian = $('<div class="durian">Durian</div>');
      $fruits.html($durian);
      expect($('.durian')).toHaveLength(3);
      $fruits.each(function () {
        expect($(this).children()).toHaveLength(1);
        expect($(this).html()).toBe('<div class="durian">Durian</div>');
      });
      // The last target receives the original node
      expect($fruits.last().children()[0]).toBe($durian[0]);
    });

    it('(Cheerio object) : should move the content into the last target with children', () => {
      const $text = load('<div></div>TEXT<p><b>moved</b></p>');
      const $b = $text('b');

      $text('body').contents().slice(0, 2).html($b);

      expect($text('div').children()[0]).toBe($b[0]);
      expect($text('p').children()).toHaveLength(0);
    });

    it('(Cheerio object) : should copy content into earlier targets it contains', () => {
      const $nested = load(
        '<section><p id="a"></p><p id="b"></p><p id="c"></p>TEXT</section>',
      );
      const supplied = $nested('body').html();

      $nested('section').contents().html($nested('section'));

      /*
       * `#a` and `#b` receive copies of the content as supplied. The original
       * contains `#c`, so `#c` is skipped.
       */
      expect($nested('body').html()).toBe(
        `<section><p id="a">${supplied}</p><p id="b">${supplied}</p><p id="c"></p>TEXT</section>`,
      );
    });

    it('(Cheerio object) : should keep children linked to their target when copying throws', () => {
      const $doc = load('<p><b></b></p><p></p>');
      const $content = $doc('<i><u></u></i>');
      Object.defineProperty($content.find('u')[0], 'attribs', {
        get() {
          throw new Error('copy');
        },
      });

      expect(() => $doc('p').html($content)).toThrow('copy');
      expect($doc('b')[0].parent).toBe($doc('p')[0]);
    });

    it('(html) : should skip text nodes', () => {
      const $text = load(mixedText);
      const $body = $text($text('body')[0].children);

      $body.html('test');

      expect($text('body').html()).toBe('<a>test</a>TEXT<b>test</b>');
    });

    it('(elem) : should set the html for its children with element', () => {
      $fruits.html($('<li class="durian">Durian</li>'));
      const html = $fruits.html();
      expect(html).toBe('<li class="durian">Durian</li>');
    });

    it('(elem) : should move the passed element (#940)', () => {
      $('.apple').html($('.orange'));
      expect($fruits.html()).toBe(
        '<li class="apple"><li class="orange">Orange</li></li><li class="pear">Pear</li>',
      );
    });

    it('() : should allow element reinsertion', () => {
      const $children = $fruits.children();

      $fruits.html('<div></div><div></div>');
      expect($fruits.children()).toHaveLength(2);

      const $remove = $fruits.children().eq(0);

      $remove.replaceWith($children);
      expect($fruits.children()).toHaveLength(4);
    });

    it('(fn) : should set html from the function return value', () => {
      const doc = load('<div><b>x</b></div><div><i>y</i></div>', {}, false);
      const seen: [number, string | null][] = [];
      const thisValues: AnyNode[] = [];

      doc('div').html(function (i, oldHtml) {
        seen.push([i, oldHtml]);
        thisValues.push(this);
        return `${oldHtml}<span>${i}</span>`;
      });

      expect(seen).toStrictEqual([
        [0, '<b>x</b>'],
        [1, '<i>y</i>'],
      ]);
      expect(thisValues).toStrictEqual(doc('div').get());
      expect(doc.html()).toBe(
        '<div><b>x</b><span>0</span></div><div><i>y</i><span>1</span></div>',
      );
    });

    it('(fn) : should call the function for text nodes but skip writing to them', () => {
      const $text = load(mixedText);
      const $body = $text($text('body')[0].children);
      const seen: [number, string | null][] = [];
      const thisValues: AnyNode[] = [];

      $body.html(function (i, oldHtml) {
        seen.push([i, oldHtml]);
        thisValues.push(this);
        return `${oldHtml}${i}`;
      });

      expect(seen).toStrictEqual([
        [0, '1'],
        [1, null],
        [2, '2'],
      ]);
      expect(thisValues).toStrictEqual($body.get());
      expect(thisValues[1].type).toBe('text');
      expect($text('body').html()).toBe('<a>10</a>TEXT<b>22</b>');
    });

    it('(fn) : should empty the element on null and skip it on undefined', () => {
      const doc = load(
        '<div><b>x</b></div><div><i>y</i></div><div><u>z</u></div>',
        {},
        false,
      );

      doc('div').html((i) => {
        if (i === 0) return null;
        if (i === 1) return;
        return '<span>2</span>';
      });

      expect(doc.html()).toBe(
        '<div></div><div><i>y</i></div><div><span>2</span></div>',
      );
    });

    it('(script value) : should add content as text', () => {
      const $data = '<a><b>';
      const $script = $('<script>').html($data) as Cheerio<Element>;

      expect($script).toHaveLength(1);
      expect($script[0].type).toBe('script');
      expect($script[0]).toHaveProperty('name', 'script');

      expect($script[0].children).toHaveLength(1);
      expect($script[0].children[0].type).toBe('text');
      expect($script[0].children[0]).toHaveProperty('data', $data);
    });
  });

  describe('.toString', () => {
    it('should render nested documents without changing their nodes', () => {
      const first = load('<b>first</b><!--between-->', {}, false).root()[0];
      const second = load('<i>last</i>', {}, false).root()[0];
      const doc = load([first, second]);
      const root = doc.root();
      const document = root[0];
      const children = [...document.children];
      const markup = '<b>first</b><!--between--><i>last</i>';

      expect(root.toString()).toBe(markup);
      expect(root.toString()).toBe(markup);
      expect(doc.html()).toBe(markup);
      expect(root).toHaveLength(1);
      expect(root[0]).toBe(document);
      expect(document.children).toHaveLength(children.length);
      for (const [index, child] of children.entries()) {
        expect(document.children[index]).toBe(child);
        expect(child.parent).toBe(document);
      }
    });

    it('should render deeply nested documents', () => {
      let document = load('<p>first</p>', {}, false).root()[0];
      for (let depth = 0; depth < 20_000; depth += 1) {
        const empty = load('', {}, false).root()[0];
        document = load([document, empty], {}, false).root()[0];
      }

      const render = () => load(document).root().toString();
      expect(render).not.toThrow();
      expect(render()).toBe('<p>first</p>');
    });

    it('should keep a rendered root selection intact', () => {
      const markup = '<p>first</p><p>last</p>';
      const root = load(markup, {}, false).root();
      const document = root[0];

      expect(root.toString()).toBe(markup);
      expect(root).toHaveLength(1);
      expect(root[0]).toBe(document);
    });

    it('() : should get the outerHTML for an element', () => {
      expect($fruits.toString()).toBe(fruits);
    });

    it('() : should return an html string for a set of elements', () => {
      expect($fruits.find('li').toString()).toBe(
        '<li class="apple">Apple</li><li class="orange">Orange</li><li class="pear">Pear</li>',
      );
    });

    it('() : should be called implicitly', () => {
      const string = [$('<foo>'), $('<bar>'), $('<baz>')].join('');
      expect(string).toBe('<foo></foo><bar></bar><baz></baz>');
    });

    it('() : should pass options', () => {
      const dom = load('&', { xml: { decodeEntities: false } });
      expect(dom.root().toString()).toBe('&');
    });
  });

  describe('.text', () => {
    it('() : gets the text for a single element', () => {
      expect($('.apple').text()).toBe('Apple');
    });

    it('() : combines all text from children text nodes', () => {
      expect($('#fruits').text()).toBe('AppleOrangePear');
    });

    it('(text) : sets the text for the child node', () => {
      $('.apple').text('Granny Smith Apple');
      expect($('.apple')[0].childNodes[0]).toHaveProperty(
        'data',
        'Granny Smith Apple',
      );
    });

    it('(text) : inserts separate nodes for all children', () => {
      $('li').text('Fruits');
      let tested = 0;
      $('li').each(function () {
        expect(this.childNodes[0].parentNode).toBe(this);
        tested++;
      });
      expect(tested).toBe(3);
    });

    it('(text) : should create a Node with the DOM level 1 API', () => {
      const $apple = $('.apple');

      $apple.text('anything');
      const textNode = $apple[0].childNodes[0];

      expect(textNode.parentNode).toBe($apple[0]);
      expect(textNode.nodeType).toBe(3);
      expect(textNode).toHaveProperty('data', 'anything');
    });

    it('(html) : should skip text nodes', () => {
      const $text = load(mixedText);
      const $body = $text($text('body')[0].children);

      $body.text('test');

      expect($text('body').html()).toBe('<a>test</a>TEXT<b>test</b>');
    });

    it('should allow functions as arguments', () => {
      $('.apple').text((idx, content) => {
        expect(idx).toBe(0);
        expect(content).toBe('Apple');
        return 'whatever mate';
      });
      expect($('.apple')[0].childNodes[0]).toHaveProperty(
        'data',
        'whatever mate',
      );
    });

    it('should allow functions as arguments for multiple elements', () => {
      $('li').text((idx) => `text${idx}`);
      $('li').each(function (this, idx) {
        expect(this.childNodes[0]).toHaveProperty('data', `text${idx}`);
      });
    });

    it('should decode special chars', () => {
      const text = $('<p>M&amp;M</p>').text();
      expect(text).toBe('M&M');
    });

    it('should work with special chars added as strings', () => {
      const text = $('<p>M&M</p>').text();
      expect(text).toBe('M&M');
    });

    it('should turn passed values to strings', () => {
      $('.apple').text(1 as never);
      expect($('.apple')[0].childNodes[0]).toHaveProperty('data', '1');
    });

    it('( undefined ) : should act as an accessor', () => {
      const $div = $('<div>test</div>');
      expect(typeof $div.text(undefined as never)).toBe('string');
      expect($div.text()).toBe('test');
    });

    it('( "" ) : should convert to string', () => {
      const $div = $('<div>test</div>');
      expect($div.text('').text()).toBe('');
    });

    it('( null ) : should convert to string', () => {
      expect(
        $('<div>')
          .text(null as never)
          .text(),
      ).toBe('null');
    });

    it('( 0 ) : should convert to string', () => {
      expect(
        $('<div>')
          .text(0 as never)
          .text(),
      ).toBe('0');
    });

    it('(str) should encode then decode unsafe characters', () => {
      const $apple = $('.apple');

      $apple.text('blah <script>alert("XSS!")</script> blah');
      expect($apple[0].childNodes[0]).toHaveProperty(
        'data',
        'blah <script>alert("XSS!")</script> blah',
      );
      expect($apple.text()).toBe('blah <script>alert("XSS!")</script> blah');

      $apple.text('blah <script>alert("XSS!")</script> blah');
      expect($apple.html()).not.toContain('<script>alert("XSS!")</script>');
    });
  });

  describe('.clone', () => {
    it('() : should return a copy', () => {
      const $src = $(
        '<div><span>foo</span><span>bar</span><span>baz</span></div>',
      ).children();
      const $elem = $src.clone();
      expect($elem).toHaveProperty('length', 3);
      expect($elem.parent()).toHaveLength(0);
      expect($elem.text()).toBe($src.text());
      $src.text('rofl');
      expect($elem.text()).not.toBe($src.text());
    });

    it('() : should return a copy of document', () => {
      const $src = load('<html><body><div>foo</div>bar</body></html>')
        .root()
        .children();
      const $elem = $src.clone();
      expect($elem).toHaveProperty('length', 1);
      expect($elem.parent()).toHaveLength(0);
      expect($elem.text()).toBe($src.text());
      $src.text('rofl');
      expect($elem.text()).not.toBe($src.text());
    });

    it('() : should preserve parsing options', () => {
      const $ = load('<div>π</div>', { xml: { decodeEntities: false } });
      const $div = $('div');

      expect($div.text()).toBe($div.clone().text());
    });

    it('() : should preserve sibling traversal', () => {
      const $ = load('<ul><li>A</li><li>B</li><li>C</li></ul>');
      const $clone = $('li').clone();

      expect($clone.eq(0).next().text()).toBe('B');
      expect($clone.eq(2).prev().text()).toBe('B');
      expect($clone.eq(0).nextAll().text()).toBe('BC');
      expect($clone.eq(2).prevAll().text()).toBe('BA');
      expect($clone.eq(0).siblings().text()).toBe('BC');
      expect($clone.filter(':first-child').text()).toBe('A');
      expect($clone.filter(':last-child').text()).toBe('C');
      expect($clone.filter(':nth-child(2)').text()).toBe('B');

      $clone.eq(1).remove();
      expect($clone.eq(0).next().text()).toBe('C');
      expect($clone.eq(2).prev().text()).toBe('A');
      expect($('ul').text()).toBe('ABC');
    });
  });
});
