import { type AnyNode, type Element, isText, type Text } from 'domhandler';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  cheerio,
  eleven,
  food,
  fruits,
  mixedText,
  text,
} from '../__fixtures__/fixtures.js';
import { Cheerio } from '../cheerio.js';
import { type CheerioAPI, load } from '../index.js';

// The class, ID or tag name of each element
function names(elements: Cheerio<AnyNode>) {
  return (elements.get() as Element[])
    .map((el) => el.attribs['class'] ?? el.attribs['id'] ?? el.name)
    .join(' ');
}

// The numeric ID of each element
function ids(elements: Cheerio<Element>) {
  return elements.toArray().map((el) => Number(el.attribs['id']));
}

describe('$(...)', () => {
  let $: CheerioAPI;

  beforeEach(() => {
    $ = load(fruits);
  });

  describe('.load', () => {
    it('should throw a TypeError if given invalid input', () => {
      expect(() => {
        // @ts-expect-error Testing invalid input
        load();
      }).toThrow('cheerio.load() expects a string');
    });
  });

  describe('.find', () => {
    it('() : should find nothing', () => {
      expect($('ul').find()).toHaveLength(0);
    });

    // #1679 - text tags not filtered
    it('(single) : should filter out text nodes', () => {
      const $root = $(`<html>\n${fruits.replaceAll('><', '>\n<')}\n</html>`);
      expect($root.find('.apple')[0].attribs).toHaveProperty('class', 'apple');
    });

    it('(single) : should skip a hole in the selection', () => {
      const $fruits = $('#fruits');
      delete $fruits[0];
      expect($fruits.find('li')).toHaveLength(0);
    });

    it('(many) : should find all matching descendant', () => {
      expect($('#fruits').find('li')).toHaveLength(3);
    });

    it('(invalid single) : should query descendants only', () => {
      expect($('#fruits').find('ul')).toHaveLength(0);
    });

    it('should query immediate descendant only', () => {
      const q = load('<foo><bar><bar></bar><bar></bar></bar></foo>');
      expect(q('foo').find('> bar')).toHaveLength(1);
    });

    it('should find siblings', () => {
      const q = load('<p class=a><p class=b></p>');
      expect(q('.a').find('+.b')).toHaveLength(1);
      expect(q('.a').find('~.b')).toHaveLength(1);
      expect(q('.a').find('+.a')).toHaveLength(0);
      expect(q('.a').find('~.a')).toHaveLength(0);
    });

    it('should find self', () => {
      const q = load('<p class=a></p>');
      expect(q('.a').find(':scope')).toHaveLength(1);
    });

    it('should query case-sensitively when in xml mode', () => {
      const q = load('<caseSenSitive allTheWay>', { xml: true });
      expect(q('caseSenSitive')).toHaveLength(1);
      expect(q('[allTheWay]')).toHaveLength(1);
      expect(q('casesensitive')).toHaveLength(0);
      expect(q('[alltheway]')).toHaveLength(0);
    });

    it('should respect the `lowerCaseTags` option (#3495)', () => {
      const q = load('<firstTag><child/></firstTag>', {
        xml: { xmlMode: true, lowerCaseTags: true },
      });
      expect(q.root().find('firstTag > child')).toHaveLength(1);
    });

    describe('(cheerio object) :', () => {
      it('returns only those nodes contained within the current selection', () => {
        const q = load(food);
        const $selection = q('#fruits').find(q('li'));

        expect($selection).toHaveLength(3);
        expect($selection[0]).toBe(q('.apple')[0]);
        expect($selection[1]).toBe(q('.orange')[0]);
        expect($selection[2]).toBe(q('.pear')[0]);
      });

      it('returns only those nodes contained within any element in the current selection', () => {
        const q = load(food);
        const $selection = q('.apple, #vegetables').find(q('li'));

        expect($selection).toHaveLength(2);
        expect($selection[0]).toBe(q('.carrot')[0]);
        expect($selection[1]).toBe(q('.sweetcorn')[0]);
      });

      it('reads the parent of each node below the context twice', () => {
        const n = 1000;
        // Three spans share each `p`, so later walks stop at a `p` already seen.
        const $doc = load(
          '<div><p><span></span><span></span><span></span></p></div>'.repeat(n),
        );
        const $divs = $doc('div');
        const $spans = $doc('span');
        const counts = { reads: 0 };
        for (const node of $doc('div, p, span')) {
          const { parent } = node;
          Object.defineProperty(node, 'parent', {
            get() {
              counts.reads++;
              return parent;
            },
          });
        }
        expect($divs.find($spans)).toHaveLength(3 * n);
        // 3n spans and n `p`s: once to search, once to record the answer.
        expect(counts.reads).toBe(2 * 4 * n);
        counts.reads = 0;
        expect($doc('nothing').find($spans)).toHaveLength(0);
        expect(counts.reads).toBe(0);
      });

      it('does not read above a node searched for inside itself', () => {
        const $doc = load('<article><section><p></p></section></article>');
        const [article] = $doc('article').toArray();
        let reads = 0;
        const { parent } = article;
        Object.defineProperty(article, 'parent', {
          get() {
            reads++;
            return parent;
          },
        });
        const $section = $doc('section');
        expect($section.find($section)).toHaveLength(0);
        // Another context node can still contain it.
        expect($doc([$section[0], article]).find($section)).toHaveLength(1);
        expect(reads).toBe(0);
      });

      it('skips vacant entries', () => {
        const q = load(food);
        const entries: Element[] = [];
        entries[1] = q('.carrot')[0];
        expect(q('#vegetables').find(q(entries)).toArray()).toStrictEqual([
          entries[1],
        ]);
      });
    });

    describe('(node) :', () => {
      it('returns node when contained within the current selection', () => {
        const q = load(food);
        const $selection = q('#fruits').find(q('.apple')[0]);

        expect($selection).toHaveLength(1);
        expect($selection[0]).toBe(q('.apple')[0]);
      });

      it('returns node when contained within any element the current selection', () => {
        const q = load(food);
        const $selection = q('#fruits, #vegetables').find(q('.carrot')[0]);

        expect($selection).toHaveLength(1);
        expect($selection[0]).toBe(q('.carrot')[0]);
      });

      it('does not return node that is not contained within the current selection', () => {
        const q = load(food);
        const $selection = q('#fruits').find(q('.carrot')[0]);

        expect($selection).toHaveLength(0);
      });
    });
  });

  describe('.children, .filter, .closest', () => {
    it.each([
      [':fruit', { pseudos: { fruit: '.apple' } }],
      [
        ':fruit',
        {
          pseudos: { fruit: (el: Element) => el.attribs['class'] === 'apple' },
        },
      ],
      ['.APPLE', { quirksMode: true }],
    ])('(%s) : should use the options %j', (selector, options) => {
      const q = load(fruits, options);
      const [apple] = q('.apple');
      expect(q('ul').children(selector).get()).toStrictEqual([apple]);
      expect(q('li').filter(selector).get()).toStrictEqual([apple]);
      expect(q('.apple').closest(selector).get()).toStrictEqual([apple]);
    });
  });

  describe('.children', () => {
    it('() : should skip text nodes', () => {
      expect($(mixedText).children()).toHaveLength(0);
    });

    it.each([
      [undefined, 'apple orange pear carrot sweetcorn'],
      ['.orange, .carrot', 'orange carrot'],
    ])(
      '(%s) : should return the matching children of all elements',
      (selector, expected) => {
        expect(names($('ul ul', food).children(selector))).toBe(expected);
      },
    );

    it('should only match immediate children, not ancestors', () => {
      expect($(food).children('li')).toHaveLength(0);
    });
  });

  describe('.contents', () => {
    beforeEach(() => {
      $ = load(text);
    });

    it('() : should get all contents', () => {
      expect($('p').contents()).toHaveLength(5);
    });

    it('() : should skip text nodes', () => {
      expect($(mixedText).contents()).toHaveLength(2);
    });

    it('() : should include text nodes', () => {
      expect($('p').contents().first()[0].type).toBe('text');
    });

    it('() : should include comment nodes', () => {
      expect($('p').contents().last()[0].type).toBe('comment');
    });
  });

  describe('.next', () => {
    it.each([
      ['.apple, .carrot', undefined, 'orange sweetcorn'],
      ['.pear, .missing', undefined, ''],
      ['.apple, .orange', '.pear', 'pear'],
    ])(
      'of %s, filtered by %s : should return "%s"',
      (start, filter, expected) => {
        expect(names($(start, food).next(filter))).toBe(expected);
      },
    );

    it('() : should skip text nodes', () => {
      expect($(mixedText).next()[0]).toHaveProperty('name', 'b');
    });

    it('() : should return elements in order', () => {
      const result = load(eleven)('.red').next();
      expect(result).toHaveLength(2);
      expect(result.eq(0).text()).toBe('Six');
      expect(result.eq(1).text()).toBe('Ten');
    });
  });

  describe('.nextAll', () => {
    it.each([
      ['.apple, .carrot', undefined, 'orange pear sweetcorn'],
      ['.pear, .missing', undefined, ''],
      ['.apple', '.pear', 'pear'],
      ['#fruits', 'li', ''],
    ])(
      'of %s, filtered by %s : should return "%s"',
      (start, filter, expected) => {
        expect(names($(start, food).nextAll(filter))).toBe(expected);
      },
    );

    it('() : should not contain duplicate elements', () => {
      const elems = $('.apple, .orange', food);
      expect(elems.nextAll()).toHaveLength(2);
    });

    it('() : should not contain text elements', () => {
      const elems = $('.apple', fruits.replaceAll('><', '>\n<'));
      expect(elems.nextAll()).toHaveLength(2);
    });
  });

  describe('.nextUntil with nested calls', () => {
    const html = '<i id="a"></i><i id="b"></i><i id="c"></i><i id="d"></i>';

    it('should preserve the outer stop condition after a nested call', () => {
      const $ = load(html);
      let nestedResult: string[] = [];
      const result = $('#a').nextUntil((i, el) => {
        if (i === 0) {
          nestedResult = $('#a')
            .nextUntil('#c')
            .map((_, el) => el.attribs['id'])
            .get();
        }
        return el.attribs['id'] === 'c';
      });

      expect(nestedResult).toStrictEqual(['b']);
      expect(result.map((_, el) => el.attribs['id']).get()).toStrictEqual([
        'b',
      ]);
    });

    it('should preserve the outer stop condition when a nested call throws', () => {
      const $ = load(html);
      const error = new Error('stop traversal');
      let caughtError: unknown;
      const result = $('#a').nextUntil((i, el) => {
        if (i === 0) {
          try {
            $('#a').nextUntil(() => {
              throw error;
            });
          } catch (error) {
            caughtError = error;
          }
        }
        return el.attribs['id'] === 'c';
      });

      expect(caughtError).toBe(error);
      expect(result.map((_, el) => el.attribs['id']).get()).toStrictEqual([
        'b',
      ]);
    });
  });

  describe('.nextUntil', () => {
    it.each([
      [
        '.apple, .orange, .carrot',
        undefined,
        undefined,
        'orange pear sweetcorn',
      ],
      ['.pear, .missing', undefined, undefined, ''],
      // The element that stops is not the first match of the selector
      ['.apple, .carrot', '.pear, .sweetcorn', undefined, 'orange'],
      ['.apple', '.missing', undefined, 'orange pear'],
      ['.apple', null, '.pear', 'pear'],
      // Not what is inside the siblings
      ['#fruits', null, 'li', ''],
    ])(
      'of %s, up to %s, filtered by %s : should return "%s"',
      (start, stop, filter, expected) => {
        expect(names($(start, food).nextUntil(stop, filter))).toBe(expected);
      },
    );

    it('() : should filter out non-element nodes', () => {
      const elems = $('<div><div></div><!-- comment -->text<div></div></div>');
      const div = elems.children().eq(0);
      expect(div.nextUntil()).toHaveLength(1);
    });

    it('(element), (selection) : should stop at any of the elements', () => {
      const $ = load(food);
      const $ends = $('.pear, .sweetcorn');
      expect(names($('.apple').nextUntil($ends[0]))).toBe('orange');
      expect(names($('.apple, .carrot').nextUntil($ends))).toBe('orange');
    });

    it('(function) : should reset the index for each starting element', () => {
      const elems = $('.apple, .carrot', food).nextUntil((i) => i === 1);
      expect(elems).toHaveLength(2);
      expect(elems[0].attribs).toHaveProperty('class', 'orange');
      expect(elems[1].attribs).toHaveProperty('class', 'sweetcorn');
    });
  });

  describe('.nextUntil and .prevUntil with many elements', () => {
    const N = 200;

    it('(selector, selector) : should find what single walks find', () => {
      const list = Array.from(
        { length: N },
        (_, i) => `<p id="${i}" class="${i % 9 ? 'x' : 'stop'}"></p>`,
      );
      const $lists = load(
        `<div>${list.slice(0, N / 2).join('text')}</div><div>${list.slice(N / 2).join('')}</div>`,
      );
      const all = $lists('p').toArray();
      const selections = [
        all,
        // In reverse
        all.map((_, i) => all[N - 1 - i]),
        // Unsorted. 11 and the number of elements have no common factor.
        all.map((_, i) => all[(i * 11) % N]),
        // From the two lists in turn
        all.slice(N / 2).flatMap((el, i) => [all[i], el]),
        // Repeated
        all.flatMap((el) => [el, el]),
        // With text
        $lists('div').contents().toArray(),
        // A text before an element
        [all[0].nextSibling!, all[7]],
      ];

      for (const starts of selections) {
        for (const method of ['nextUntil', 'prevUntil'] as const) {
          for (const stop of ['.stop', $lists('.stop'), undefined]) {
            for (const filter of ['.x', undefined]) {
              const single = starts.flatMap((el) =>
                ids($lists(el)[method](stop, filter)),
              );
              expect(ids($lists(starts)[method](stop, filter))).toEqual([
                ...new Set(single),
              ]);
            }
          }
        }
      }

      // Single walks from a text find its siblings as well.
      const next = $lists([all[0].nextSibling!, all[7]]).nextUntil('.stop');
      expect(ids(next)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      const prev = $lists([all[8].nextSibling!, all[1]]).prevUntil('.stop');
      expect(ids(prev)).toEqual([8, 7, 6, 5, 4, 3, 2, 1]);
    });

    it.each(['nextUntil', 'prevUntil'] as const)(
      '(positional selector and fn) : %s should test the elements of every walk',
      (method) => {
        const onTest = vi.fn<() => void>();
        const pseudos: Record<string, () => boolean> = {
          probe() {
            onTest();
            return false;
          },
        };
        const $p = load(
          Array.from({ length: N }, (_, i) => `<p id="${i}"></p>`).join(''),
          { pseudos },
        )('p');
        const count = (N * (N - 1)) / 2;
        const last = method === 'nextUntil' ? N - 1 : 0;

        expect(ids($p[method](null, `:eq(${count - 1})`))).toEqual([last]);
        expect(ids($p[method](null, (i) => i === count - 1))).toEqual([last]);

        $p[method](':probe');
        expect(onTest).toHaveBeenCalledTimes(count);

        onTest.mockClear();
        $p[method](() => {
          onTest();
          $p.first()[method]('p');
          return false;
        });
        expect(onTest).toHaveBeenCalledTimes(count);
      },
    );

    it.each([
      ['nextUntil', 'next'],
      ['prevUntil', 'prev'],
    ] as const)('(selector) : %s should not repeat walks', (method, link) => {
      const list = Array.from({ length: 2 * N }, (_, i) => `<p id="${i}"/>`);
      const $lists = load(
        `<div>${list.slice(0, N).join('')}</div><div>${list.slice(N).join('')}</div>`,
        { xml: true },
      );
      const onRead = vi.fn<() => void>();
      $lists('p').each((_, el) => {
        const value = el[link];
        Object.defineProperty(el, link, {
          get() {
            onRead();
            return value;
          },
        });
      });

      const rest = Array.from({ length: N - 1 }, (_, i) =>
        method === 'nextUntil' ? i + 1 : i,
      );
      for (const filter of ['p', undefined]) {
        onRead.mockClear();
        const found = $lists('p')[method]('.stop', filter);
        // One for each element. Repeating the walks takes about N * N reads.
        expect(onRead).toHaveBeenCalledTimes(2 * N);
        expect(ids(found)).toEqual([...rest, ...rest.map((id) => id + N)]);
      }
    });
  });

  describe('.prev', () => {
    it.each([
      ['.pear, .sweetcorn', undefined, 'orange carrot'],
      ['.apple, .missing', undefined, ''],
      ['.orange, .pear', '.apple', 'apple'],
    ])(
      'of %s, filtered by %s : should return "%s"',
      (start, filter, expected) => {
        expect(names($(start, food).prev(filter))).toBe(expected);
      },
    );

    it('() : should skip text nodes', () => {
      expect($($(mixedText)[2]).prev()[0]).toHaveProperty('name', 'a');
    });

    it('() : should maintain elements order', () => {
      const sel = load(eleven)('.sel');
      expect(sel).toHaveLength(3);
      expect(sel.eq(0).text()).toBe('Three');
      expect(sel.eq(1).text()).toBe('Nine');
      expect(sel.eq(2).text()).toBe('Eleven');

      // Swap last elements
      const el = sel[2];
      sel[2] = sel[1];
      sel[1] = el;

      const result = sel.prev();
      expect(result).toHaveLength(3);
      expect(result.eq(0).text()).toBe('Two');
      expect(result.eq(1).text()).toBe('Ten');
      expect(result.eq(2).text()).toBe('Eight');
    });
  });

  describe('.prevAll', () => {
    it.each([
      ['.pear', undefined, 'orange apple'],
      ['.apple, .missing', undefined, ''],
    ])(
      'of %s, filtered by %s : should return "%s"',
      (start, filter, expected) => {
        expect(names($(start, food).prevAll(filter))).toBe(expected);
      },
    );

    it('() : should not contain text elements', () => {
      const elems = $('.pear', fruits.replaceAll('><', '>\n<'));
      expect(elems.prevAll()).toHaveLength(2);
    });

    it('() : should operate over all elements in the selection', () => {
      expect($('.orange, .sweetcorn', food).prevAll()).toHaveLength(2);
    });

    it('() : should not contain duplicate elements', () => {
      const elems = $('.orange, .pear', food);
      expect(elems.prevAll()).toHaveLength(2);
    });

    describe('(selector) :', () => {
      it('should filter returned elements', () => {
        const elems = $('.pear').prevAll('.apple');
        expect(elems).toHaveLength(1);
      });

      it("should not consider siblings's descendents", () => {
        const elems = $('#vegetables', food).prevAll('li');
        expect(elems).toHaveLength(0);
      });
    });
  });

  describe('.prevUntil', () => {
    it.each([
      ['.pear', undefined, undefined, 'orange apple'],
      ['.apple, .missing', undefined, undefined, ''],
      // The element that stops is not the first match of the selector
      ['.pear, .sweetcorn', '.apple, .carrot', undefined, 'orange'],
      ['.pear', '.missing', undefined, 'orange apple'],
      ['.pear', null, '.apple', 'apple'],
      // Not what is inside the siblings
      ['#vegetables', null, 'li', ''],
    ])(
      'of %s, up to %s, filtered by %s : should return "%s"',
      (start, stop, filter, expected) => {
        expect(names($(start, food).prevUntil(stop, filter))).toBe(expected);
      },
    );

    it('() : should filter out non-element nodes', () => {
      const elems = $(
        '<div class="1"><div class="2"></div><!-- comment -->text<div class="3"></div></div>',
      );
      const div = elems.children().last();
      expect(div.prevUntil()).toHaveLength(1);
    });

    it('() : should operate over all elements in the selection', () => {
      const elems = $('.pear, .sweetcorn', food);
      expect(elems.prevUntil()).toHaveLength(3);
    });

    it('() : should not contain duplicate elements', () => {
      const elems = $('.orange, .pear', food);
      expect(elems.prevUntil()).toHaveLength(2);
    });

    it('(selector) : should return all preceding siblings until selector', () => {
      const elems = $('.pear').prevUntil('.apple');
      expect(elems).toHaveLength(1);
      expect(elems[0].attribs).toHaveProperty('class', 'orange');
    });

    it('(element), (selection) : should stop at any of the elements', () => {
      const $ = load(food);
      const $ends = $('.apple, .carrot');
      expect(names($('.pear').prevUntil($ends[0]))).toBe('orange');
      expect(names($('.pear, .sweetcorn').prevUntil($ends))).toBe('orange');
    });

    it('(function) : should reset the index for each starting element', () => {
      const elems = $('.pear, .sweetcorn', food).prevUntil((i) => i === 1);
      expect(elems).toHaveLength(2);
      expect(elems[0].attribs).toHaveProperty('class', 'orange');
      expect(elems[1].attribs).toHaveProperty('class', 'carrot');
    });
  });

  describe('.siblings', () => {
    it.each([
      ['.orange', undefined, 'apple pear'],
      ['.orange, .carrot', '.apple, .sweetcorn', 'apple sweetcorn'],
      ['#vegetables', undefined, 'fruits'],
      // Not what is inside the siblings (#374)
      ['#fruits', 'li', ''],
    ])(
      'of %s, filtered by %s : should return "%s"',
      (start, filter, expected) => {
        expect(names($(start, food).siblings(filter))).toBe(expected);
      },
    );

    it('() : when two elements are siblings to each other they have to be included', () => {
      const spaced = fruits.replaceAll('><', '>\n<');
      const $siblings = $('.apple, .orange', spaced).siblings();
      expect(names($siblings)).toBe('apple orange pear');
    });

    it('(cheerio) : test filtering with cheerio object', () => {
      $ = load(food);
      const $filter = $('.orange, .sweetcorn');
      const $siblings = $('.apple, .carrot').siblings($filter);
      expect(names($siblings)).toBe('orange sweetcorn');
    });
  });

  describe('.parents', () => {
    it.each([
      ['.orange', undefined, 'fruits food body html'],
      // Starts with the parents of the last element
      ['li', undefined, 'vegetables fruits food body html'],
      ['li', 'ul', 'vegetables fruits food'],
      ['html, .missing', undefined, ''],
    ])(
      'of %s, filtered by %s : should return "%s"',
      (start, filter, expected) => {
        expect(names(load(food)(start).parents(filter))).toBe(expected);
      },
    );
  });

  it('.siblings should skip holes in the selection', () => {
    const $holes = $('li', food);
    const $dense = $holes.not('.apple, .orange');
    delete $holes[0];
    delete $holes[1];
    expect($holes.siblings().get()).toStrictEqual($dense.siblings().get());
  });

  describe('.parentsUntil', () => {
    beforeEach(() => {
      $ = load(food);
    });

    it.each([
      // Starts with the parents of the last element
      ['li', undefined, undefined, 'vegetables fruits food body html'],
      ['.orange', '#food, body', undefined, 'fruits'],
      ['.orange', '#fruits', undefined, ''],
      ['.orange', '.apple', undefined, 'fruits food body html'],
      ['li', 'html', '#fruits, body', 'fruits body'],
      ['html, .missing', undefined, undefined, ''],
    ])(
      'of %s, up to %s, filtered by %s : should return "%s"',
      (start, stop, filter, expected) => {
        expect(names($(start).parentsUntil(stop, filter))).toBe(expected);
      },
    );

    it('(element), (selection) : should stop at the element', () => {
      const $food = $('#food');
      const [body] = $('body');
      expect(names($('.orange').parentsUntil($food))).toBe('fruits');
      expect(names($('.orange').parentsUntil(body))).toBe('fruits food');
    });

    it('(function) : should reset the index for each starting element', () => {
      const result = $('.apple, .carrot').parentsUntil((i) => i === 1);
      expect(result).toHaveLength(2);
      expect(result[0]).toBe($('#vegetables')[0]);
      expect(result[1]).toBe($('#fruits')[0]);
    });
  });

  describe('.parent', () => {
    it('() : should return the parent of each matched element', () => {
      let result = $('.orange').parent();
      expect(result).toHaveLength(1);
      expect(result[0].attribs).toHaveProperty('id', 'fruits');
      result = $('li', food).parent();
      expect(result).toHaveLength(2);
      expect(result[0].attribs).toHaveProperty('id', 'fruits');
      expect(result[1].attribs).toHaveProperty('id', 'vegetables');
    });

    it('() : should not contain duplicate elements', () => {
      expect($('li').parent()).toHaveLength(1);
      expect($('.apple, .pear').parent()).toHaveLength(1);
    });

    it('(selector) : should filter the matched parent elements by the selector', () => {
      const parents = $('.orange').parent();
      expect(parents).toHaveLength(1);
      expect(parents[0].attribs).toHaveProperty('id', 'fruits');
      const fruits = $('li', food).parent('#fruits');
      expect(fruits).toHaveLength(1);
      expect(fruits[0].attribs).toHaveProperty('id', 'fruits');
    });
  });

  describe('.closest', () => {
    it('() : should return an empty array', () => {
      const result = $('.orange').closest();
      expect(result).toHaveLength(0);
      expect(result).toBeInstanceOf(Cheerio);
    });

    it.each([
      ['.orange', '#food', 'food'],
      ['.orange', 'ul', 'fruits'],
      ['.orange', 'li', 'orange'],
      ['.orange', '.apple', ''],
    ])('of %s, (%s) : should return "%s"', (start, selector, expected) => {
      const $closest = $(start, food).closest(selector) as Cheerio<Element>;
      expect(names($closest)).toBe(expected);
    });

    it('(selector) : should find the closest element of each item, removing duplicates', () => {
      const result = $('li', food).closest('ul');
      expect(result).toHaveLength(2);
    });

    it('() : should not break if the selector does not have any results', () => {
      const result = $('.saladbar', food).closest('ul');
      expect(result).toHaveLength(0);
    });

    it('(selector) : should find closest element for text nodes', () => {
      const textNode = $('.apple', food).contents().first();
      const result = textNode.closest('#food') as Cheerio<Element>;
      expect(result[0].attribs).toHaveProperty('id', 'food');
    });

    it('(fn) : should dedupe in linear time (no O(n^2) membership scan)', () => {
      /*
       * N distinct matches: pre-fix `set.includes` scans a growing array,
       * giving sum(0..N-1) = O(N^2) comparisons. The fix upgrades to a Set.
       */
      const N = 2000;
      const $big = load(
        `<div>${'<div class="t"><span></span></div>'.repeat(N)}</div>`,
      );
      const spans = $big('span');
      expect(spans).toHaveLength(N);

      const origIncludes = Array.prototype.includes;
      let includesWork = 0;
      const spy = vi
        .spyOn(Array.prototype, 'includes')
        .mockImplementation(function (this: unknown[], ...args) {
          includesWork += this.length;
          return origIncludes.apply(this, args);
        });
      let result: Cheerio<AnyNode>;
      try {
        /*
         * A predicate selector avoids css-select internals, so the only
         * Array#includes in play is the dedup scan under test.
         */
        result = spans.closest((_i, el) => el.name === 'div');
      } finally {
        spy.mockRestore();
      }

      expect(result).toHaveLength(N);
      /*
       * Fixed: 5050, the scans that happen before the Set upgrade at 100
       * entries. Pre-fix: N*(N-1)/2, about 2M for N=2000.
       */
      expect(includesWork).toBeLessThan(N * 10);
    });
  });

  describe('.each', () => {
    it('( (i, elem) -> ) : should loop selected returning fn with (i, elem)', () => {
      const items: Element[] = [];
      const classes = ['apple', 'orange', 'pear'];
      $('li').each(function (idx, elem) {
        items[idx] = elem;
        expect(this.attribs).toHaveProperty('class', classes[idx]);
      });
      expect(items[0].attribs).toHaveProperty('class', 'apple');
      expect(items[1].attribs).toHaveProperty('class', 'orange');
      expect(items[2].attribs).toHaveProperty('class', 'pear');
    });

    it('( (i, elem) -> ) : should break iteration when the iterator function returns false', () => {
      let iterationCount = 0;
      $('li').each((idx) => {
        iterationCount++;
        return idx < 1;
      });

      expect(iterationCount).toBe(2);
    });
  });

  describe('[Symbol.iterator]', () => {
    it('should yield each element', () => {
      // The equivalent of: for (const element of $('li')) ...
      const $li = $('li');
      const iterator = $li[Symbol.iterator]() as Iterator<Element, Element>;
      expect(iterator.next().value.attribs).toHaveProperty('class', 'apple');
      expect(iterator.next().value.attribs).toHaveProperty('class', 'orange');
      expect(iterator.next().value.attribs).toHaveProperty('class', 'pear');
      expect(iterator.next().done).toBe(true);
    });
  });

  describe('.map', () => {
    it('(fn) : should be invoked with the correct arguments and context', () => {
      const $fruits = $('li');
      const calls: unknown[] = [];

      $fruits.map(function (...args) {
        calls.push([this, ...args]);
        return null;
      });

      expect(calls).toStrictEqual($fruits.get().map((el, i) => [el, i, el]));
    });

    it('(fn) : should ignore `null` and `undefined` returned by iterator', () => {
      const values = [null, undefined, 1];

      expect(
        $('li')
          .map((i) => values[i])
          .get(),
      ).toStrictEqual([1]);
    });

    it('(fn) : should perform a shallow merge on arrays returned by iterator', () => {
      const $mapped = $('.apple, .pear').map((i) => [
        i,
        [3, 4],
        null,
        undefined,
      ]);

      expect($mapped).toBeInstanceOf(Cheerio);
      expect($mapped.get()).toStrictEqual([
        0,
        [3, 4],
        null,
        undefined,
        1,
        [3, 4],
        null,
        undefined,
      ]);
    });

    it('(fn) : should accumulate in linear time (no O(n^2) concat copies)', () => {
      /*
       * Pre-fix `elems = elems.concat(val)` copies the whole accumulator each
       * iteration, giving sum(0..N-1) = O(N^2) work. The fix uses `push`.
       */
      const N = 4000;
      const $big = load('<div></div>'.repeat(N));
      const sel = $big('div');
      expect(sel).toHaveLength(N);

      const origConcat = Array.prototype.concat;
      let concatWork = 0;
      const spy = vi
        .spyOn(Array.prototype, 'concat')
        .mockImplementation(function (this: unknown[], ...args) {
          concatWork += this.length;
          return origConcat.apply(this, args) as unknown[];
        });
      let mapped: Cheerio<Element>;
      try {
        mapped = sel.map((_i, el) => el);
      } finally {
        spy.mockRestore();
      }

      expect(mapped).toHaveLength(N);
      // Fixed: 0, as `push` replaces `concat`. Pre-fix: about 8M for N=4000.
      expect(concatWork).toBeLessThan(N * 10);
    });
  });

  describe('.filter', () => {
    it('(selector), (selection), (element) : should keep the matching elements', () => {
      const $li = $('li');
      const $ends = $('.apple, .pear');
      expect(names($li.filter('.apple, .pear'))).toBe('apple pear');
      expect(names($li.filter($ends))).toBe('apple pear');
      expect(names($li.filter($ends[1]))).toBe('pear');
      // Only the selected elements, not what is inside them
      expect($('#fruits').filter('li')).toHaveLength(0);
    });

    it('should not rescan the selection for each input element', () => {
      const rows = load('<li></li>'.repeat(512))('li');
      const matches = rows.slice(256);
      const first = matches[0];
      let reads = 0;
      Object.defineProperty(matches, 0, {
        get() {
          reads++;
          return first;
        },
      });

      const input = $([rows[511], ...rows, first]);
      const result = input.filter(matches);
      expect(result).toHaveLength(matches.length + 2);
      expect(result[0]).toBe(rows[511]);
      expect(result[1]).toBe(first);
      expect(result.get(-1)).toBe(first);
      // Four scans, then once for the index.
      expect(reads).toBe(5);
    });

    it("(fn) : should reduce the set of matched elements to those that pass the function's test", () => {
      const orange = $('li')
        .filter(function (i, el) {
          expect(this).toBe(el);
          expect(el.tagName).toBe('li');
          expect(i).toBeTypeOf('number');
          return $(this).attr('class') === 'orange';
        })
        .text();

      expect(orange).toBe('Orange');
    });

    it('should also iterate over text nodes (#1867)', () => {
      const text = $('<a>a</a>b<c></c>')
        .filter((_, el): el is Text => isText(el))
        .get(0);

      expect(text?.data).toBe('b');
    });

    it('(null) : should return an empty selection rather than throwing', () => {
      // Matches jQuery, which winnows a nullish filter down to no matches.
      expect($('li').filter(null as never)).toHaveLength(0);
      expect($('li').filter(undefined as never)).toHaveLength(0);
    });
  });

  describe('.filterArray', () => {
    it('should preserve the XML mode argument', () => {
      const q = load('<root><child/></root>', { xml: true });
      const nodes = q('*').toArray();
      expect(q('*').filterArray(nodes, 'ROOT', true)).toEqual([]);
      expect(q('*').filterArray(nodes, 'ROOT', false)).toEqual([q('root')[0]]);
    });

    it('should use XML mode from the selector options when omitted', () => {
      const q = load('<root><child/></root>', { xml: true });
      expect(
        q('*').filterArray(q('*').toArray(), 'ROOT', undefined, undefined, {
          xmlMode: true,
        }),
      ).toEqual([]);
    });

    it('should prefer the XML mode argument over the selector options', () => {
      const q = load('<root><child/></root>', { xml: true });
      expect(
        q('*').filterArray(q('*').toArray(), 'ROOT', false, undefined, {
          xmlMode: true,
        }),
      ).toEqual([q('root')[0]]);
    });

    it('should use the root from the selector options when omitted', () => {
      const q = load('<ul><li>first</li></ul>');
      const other = load('<ul><li>second</li></ul>');
      const nodes = [...q('li').toArray(), ...other('li').toArray()];
      expect(
        q('*').filterArray(nodes, 'ul:first li', undefined, undefined, {
          root: other.root()[0],
        }),
      ).toEqual(other('li').toArray());
    });

    it('should prefer the root argument over the selector options', () => {
      const q = load('<ul><li>first</li></ul>');
      const other = load('<ul><li>second</li></ul>');
      const nodes = [...q('li').toArray(), ...other('li').toArray()];
      expect(
        q('*').filterArray(nodes, 'ul:first li', undefined, other.root()[0], {
          root: q.root()[0],
        }),
      ).toEqual(other('li').toArray());
    });
  });

  describe('.not', () => {
    it('(selector), (selection), (element) : should drop the matching elements', () => {
      const $li = $('li');
      const $orange = $('.orange');
      const [apple] = $li;
      expect(names($li.not('.pear'))).toBe('apple orange');
      expect(names($li.not($orange))).toBe('apple pear');
      expect(names($li.not(apple))).toBe('orange pear');
      // Only the selected elements, not what is inside them
      expect($('#fruits').not('li')).toHaveLength(1);
    });

    it("(fn) : should reduce the set of matched elements to those that do not pass the function's test", () => {
      const $fruits = $('li');

      const $notOrange = $fruits.not(function (i, el) {
        expect(this).toBe(el);
        expect(el).toHaveProperty('name', 'li');
        expect(i).toBeTypeOf('number');
        return $(this).attr('class') === 'orange';
      });

      expect($notOrange).toHaveLength(2);
      expect($notOrange[0]).toBe($fruits[0]);
      expect($notOrange[1]).toBe($fruits[2]);
    });
  });

  describe('.has', () => {
    beforeEach(() => {
      $ = load(food);
    });

    it('(selector) : should reduce the set of matched elements to those with descendants that match the selector', () => {
      const $fruits = $('#fruits,#vegetables').has('.pear');
      expect($fruits).toHaveLength(1);
      expect($fruits[0]).toBe($('#fruits')[0]);
    });

    it('(selector) : should only consider nested elements', () => {
      const $empty = $('#fruits').has('#fruits');
      expect($empty).toHaveLength(0);
    });

    it('(element) : should reduce the set of matched elements to those that are ancestors of the provided element', () => {
      const $fruits = $('#fruits,#vegetables').has($('.pear')[0]);
      expect($fruits).toHaveLength(1);
      expect($fruits[0]).toBe($('#fruits')[0]);
    });

    it('(element) : should only consider nested elements', () => {
      const $fruits = $('#fruits');
      const fruitsEl = $fruits[0];
      const $empty = $fruits.has(fruitsEl);

      expect($empty).toHaveLength(0);
    });
  });

  describe('.first & .last', () => {
    it('() : should return the first and the last item', () => {
      expect(names($('li').first())).toBe('apple');
      expect(names($('li').last())).toBe('pear');
      expect($().first()).toHaveLength(0);
      expect($().last()).toHaveLength(0);
    });
  });

  describe('.eq', () => {
    it('(i) : should return the element at the specified index', () => {
      expect(names($('li').eq(1))).toBe('orange');
      expect(names($('li').eq(-1))).toBe('pear');
      expect($('li').eq(3)).toHaveLength(0);
    });

    it('(i) : should return values that are not nodes', () => {
      const $texts = $('li').map((_, el) => $(el).text());
      expect($texts.eq(1).toArray()).toStrictEqual(['Orange']);
      expect($texts.last().toArray()).toStrictEqual(['Pear']);
      const $null = $('li').map(() => [null]);
      expect($null.eq(1).toArray()).toStrictEqual([null]);
      const sparse: AnyNode[] = $('li').toArray();
      sparse.length += 1;
      expect($(sparse).eq(-1)).toHaveLength(0);
      expect($(sparse).last()).toHaveLength(0);
      sparse.reverse();
      expect($(sparse).first()).toHaveLength(0);
      const $hole = $(sparse.slice(0, 1));
      expect($hole.last()).toHaveLength(0);
      expect($hole.eq(-1)).toHaveLength(0);
      expect($hole.eq(0)).toHaveLength(1);
    });
  });

  describe('.get', () => {
    it('(i) : should return the element at the specified index', () => {
      const $li = $('li');
      expect($li.get(1)).toBe($li[1]);
      expect($li.get(-1)).toBe($li[2]);
    });

    it('() : should return an array containing all of the collection', () => {
      const $li = $('li');
      expect($li.get()).toStrictEqual([$li[0], $li[1], $li[2]]);
    });
  });

  describe('.index', () => {
    it('() : should return the index among the siblings', () => {
      expect($('.orange').index()).toBe(1);
      expect($('<div/>').index()).toBe(-1);
    });

    it('(selector) : should return the index among the matches', () => {
      expect($('.apple').index('#fruits, li')).toBe(1);
      expect($('.apple').index('#fuits')).toBe(-1);
      expect($('<div/>').index('*')).toBe(-1);
    });

    it('(node), (selection) : should return the index in the current selection', () => {
      const $lis = $('li');
      const $list = $('#fruits');
      expect($lis.index($lis[1])).toBe(1);
      expect($lis.index($('.orange, .pear'))).toBe(1);
      expect($lis.index($list[0])).toBe(-1);
      expect($lis.index($list)).toBe(-1);
      expect($('.not-fruit').index($list[0])).toBe(-1);
      expect($('.not-fruit').index($list)).toBe(-1);

      const $removed = $('.apple').remove();
      expect($removed.index($removed[0])).toBe(0);
    });
  });

  describe('.slice', () => {
    it('should return the elements in the given range', () => {
      expect(names($('li').slice(1))).toBe('orange pear');
      expect(names($('li').slice(1, 2))).toBe('orange');
      expect(names($('li').slice(-1))).toBe('pear');
    });
  });

  describe('positional traversal stack', () => {
    it.each([
      ['first', '.apple', (el: Cheerio<Element>) => el.first()],
      ['last', '.missing', (el: Cheerio<Element>) => el.last()],
      ['eq', '.apple', (el: Cheerio<Element>) => el.eq(0)],
    ] as const)(
      '%s preserves the previous selection for %s',
      (_method, selector, select) => {
        const previous = $('li').filter(selector);
        const selected = select(previous);

        expect(selected.toArray()).toStrictEqual(previous.toArray());
        expect(selected.end()).toBe(previous);
        expect(selected.end().end().toArray()).toStrictEqual($('li').toArray());
      },
    );
  });

  describe('.end', () => {
    it('() : should return an empty selection at the end of the chain', () => {
      const $end = $('#fruits').children().end().end().end();
      expect($end).toBeInstanceOf(Cheerio);
      expect($end).toHaveLength(0);
    });

    it.each<[string, (el: Cheerio<Element>) => Cheerio<unknown>]>([
      ['find', ($el) => $el.find('.apple')],
      ['filter', ($el) => $el.filter('.apple')],
      ['map', ($el) => $el.map((_, el) => el)],
      ['contents', ($el) => $el.contents()],
      ['eq', ($el) => $el.eq(1)],
      ['first', ($el) => $el.first()],
      ['last', ($el) => $el.last()],
      ['slice', ($el) => $el.slice(1)],
      ['children', ($el) => $el.children()],
      ['parent', ($el) => $el.parent()],
      ['parents', ($el) => $el.parents()],
      ['closest', ($el) => $el.closest('ul')],
      ['siblings', ($el) => $el.siblings()],
      ['next', ($el) => $el.next()],
      ['nextAll', ($el) => $el.nextAll()],
      ['prev', ($el) => $el.prev()],
      ['prevAll', ($el) => $el.prevAll()],
      ['clone', ($el) => $el.clone()],
    ])('() : should return the selection before .%s', (_name, traverse) => {
      const $fruits = $('#fruits').children();
      expect(traverse($fruits).end()).toBe($fruits);
    });
  });

  describe('.add', () => {
    beforeEach(() => {
      $ = load(food);
    });

    it.each([
      ['.orange', '.apple', 'apple orange'],
      ['.orange', '.orange', 'orange'],
      ['.orange', '.pear', 'orange pear'],
      ['.orange', '#fruits', 'fruits orange'],
      ['#fruits', '.orange', 'fruits orange'],
      ['.pear', '.apple, .orange', 'apple orange pear'],
      ['.pear', '#fruits li', 'apple orange pear'],
      ['.apple', '.orange, .pear', 'apple orange pear'],
      ['#fruits', '#fruits li', 'fruits apple orange pear'],
    ])(
      'should add to %s the elements of %s in document order',
      (start, added, expected) => {
        const $start = $(start);
        const $added = $(added);
        const elements = $added.get();
        expect(names($start.add(added))).toBe(expected);
        expect(names($start.add($added))).toBe(expected);
        expect(names($start.add(elements))).toBe(expected);
      },
    );

    it('(element) : should add the element in document order', () => {
      const [apple] = $('.apple');
      expect(names($('.orange').add(apple))).toBe('apple orange');
      expect(names($('.apple').add(apple))).toBe('apple');
    });

    it('(selector, context) : should only add matches in the context', () => {
      const $added = $('#fruits').add('li', '#vegetables');
      expect(names($added)).toBe('fruits carrot sweetcorn');
    });

    // The order of nodes from different documents is undefined
    it('should add elements from different documents', () => {
      const $div = $('<div></div>').add('#fruits');
      expect($div).toHaveLength(2);
      expect($div.is('div')).toBe(true);
      expect($div.is('#fruits')).toBe(true);

      const $apple = $('.apple').add('<li class="banana">banana</li>');
      expect($apple).toHaveLength(2);
      expect($apple.is('.apple')).toBe(true);
      expect($apple.is('.banana')).toBe(true);
    });

    // #834
    it('should leave the original selection as it is', () => {
      const $apple = $('.apple');
      const $pear = $('.pear');
      $apple.add($pear).addClass('red');
      expect($('.red').get()).toStrictEqual([$apple[0], $pear[0]]);

      $pear.addClass('green');
      expect($pear.hasClass('green')).toBe(true);
      expect($apple.hasClass('green')).toBe(false);
    });
  });

  describe('.addBack', () => {
    it('() : should add the previous selection in document order', () => {
      $ = load(food);
      const $apple = $('.apple');
      expect(names($('.orange').siblings().addBack())).toBe(
        'apple orange pear',
      );
      expect(names($('#fruits').children().addBack())).toBe(
        'fruits apple orange pear',
      );
      expect($apple.parent().addBack()[1]).toBe($apple[0]);
      expect(names($apple.parents().addBack())).toBe(
        'html body food fruits apple',
      );
    });

    it('(filter) : should filter the previous selection', () => {
      expect(names($('li').eq(1).addBack('.apple'))).toBe('apple orange');
    });

    it('() : should return the selection when there is no previous one', () => {
      const $div = cheerio('<div>');
      expect($div.addBack()).toBe($div);
    });
  });

  describe('.is', () => {
    it('should stop indexing the selection at the first match', () => {
      const rows = load('<li></li>'.repeat(6))('li');
      const matches = rows.slice(4);
      const last = matches[1];
      let reads = 0;
      Object.defineProperty(matches, 1, {
        get() {
          reads++;
          return last;
        },
      });

      expect(rows.slice(0, 5).is(matches)).toBe(true);
      // The four misses read the last item. The fifth lookup matches the first.
      expect(reads).toBe(4);
    });

    it('() : should return false', () => {
      expect($('li.apple').is()).toBe(false);
    });

    it('should return whether any element matches', () => {
      const $li = $('li');
      expect($li.is('.pear')).toBe(true);
      expect($li.is('ul')).toBe(false);
      expect($li.is($('.pear'))).toBe(true);
      expect($li.is($('ul'))).toBe(false);
      expect($li.is($('.pear')[0])).toBe(true);
      expect($li.is($('ul')[0])).toBe(false);
      expect(
        $li.is(function (i, el) {
          return this === el && $li[i] === el && i === 2;
        }),
      ).toBe(true);
      expect($li.is(() => false)).toBe(false);
    });
  });
});
