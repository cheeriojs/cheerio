import { parseDocument } from 'htmlparser2';
import { html } from 'parse5';
import { adapter } from 'parse5-htmlparser2-tree-adapter';
import { describe, expect, it } from 'vitest';

import { load } from '../index.js';

// Select from a tree that htmlparser2 built.
function imported(source: string, selector: string) {
  return load(parseDocument(source))(selector);
}

// A `textarea` holds text in HTML and elements in SVG and MathML.
const inHtml = ['<textarea><x>', '<textarea>&lt;x&gt;</textarea>'];
// SVG and MathML each restore the case of their own names.
const inSvg = ['<clippath/>', '<clipPath></clipPath>'];
const inMath = ['<mi definitionurl/>', '<mi definitionURL=""></mi>'];

describe('parse5 adapter', () => {
  it.each([
    [
      'a document',
      load('').root(),
      ['<td><textarea><x>', '<td><textarea>&lt;x&gt;</textarea></td>'],
    ],
    [
      'the contents of a template in a form',
      load('<form><template></template></form>')('template').contents(),
      [
        '<td><form><textarea><x>',
        '<td><form><textarea>&lt;x&gt;</textarea></form></td>',
      ],
    ],
    ['an htmlparser2 element', imported('<a></a>', 'a'), inHtml],
    ['an htmlparser2 `svg`', imported('<svg></svg>', 'svg'), inSvg],
    ['an htmlparser2 element in SVG', imported('<svg><a></svg>', 'a'), inSvg],
    [
      'an htmlparser2 element in a parse5 SVG element',
      load('<svg><g></g></svg>')('g')
        .remove()
        .append(imported('<a></a>', 'a'))
        .children(),
      inSvg,
    ],
    [
      'an htmlparser2 element in a `foreignObject`',
      imported('<svg><foreignObject><a></foreignObject></svg>', 'a'),
      inHtml,
    ],
    [
      'an htmlparser2 element that left its `svg` after html()',
      imported('<svg><a></svg>', 'a').html('').remove(),
      inSvg,
    ],
    [
      'an htmlparser2 element in MathML',
      imported('<math><mrow></math>', 'mrow'),
      inMath,
    ],
  ])('should parse what html() sets on %s', (_, target, [markup, expected]) => {
    expect(target.html(markup).html()).toBe(expected);
  });

  it('should give the original node to another tree adapter', () => {
    const document = parseDocument('');
    const getNamespaceURI: typeof adapter.getNamespaceURI = (node) =>
      Object.is(node, document) ? html.NS.SVG : adapter.getNamespaceURI(node);
    const $ = load(document, { treeAdapter: { ...adapter, getNamespaceURI } });

    expect($.root().html(inSvg[0]).html()).toBe(inSvg[1]);
  });
});
