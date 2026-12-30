import type { Document } from 'domhandler';
import { parseDocument as parseWithHtmlparser2 } from 'htmlparser2';
import { describe, expect, it } from 'vitest';

import { getParse } from './parse.js';
import { parseWithParse5 } from './parsers/parse5-adapter.js';

const defaultOpts = { _useHtmlParser2: false };

const parse = getParse((content, options, isDocument, context) =>
  options._useHtmlParser2
    ? parseWithHtmlparser2(content, options)
    : parseWithParse5(content, options, isDocument, context),
);

function rootTest(root: Document) {
  expect(root).toHaveProperty('type', 'root');

  expect(root.nextSibling).toBeNull();
  expect(root.previousSibling).toBeNull();
  expect(root.parentNode).toBeNull();

  const child = root.childNodes[0];
  expect(child.parentNode).toBe(root);
}

describe('parse', () => {
  describe('.parse', () => {
    it.each([
      ['<h2></h2><p></p>', false, ['tag', 'tag']],
      ['<!-- comment -->', false, ['comment']],
      ['text', false, ['text']],
      ['<script></script>', false, ['script']],
      ['<style></style>', false, ['style']],
      ['<!doctype html>', true, ['directive', 'tag']],
    ])('should add root to: %s', (html, isDocument, types) => {
      const root = parse(html, defaultOpts, isDocument, null);
      rootTest(root);
      expect(root.childNodes.map((node) => node.type)).toStrictEqual(types);
    });

    it('should simply return root', () => {
      const root = parse('<html></html>', defaultOpts, true, null);
      expect(parse(root, defaultOpts, true, null)).toBe(root);
    });

    it('should pass the options for including the location info to parse5', () => {
      const root = parse(
        '<p>Hello</p>',
        { ...defaultOpts, sourceCodeLocationInfo: true },
        false,
        null,
      );
      const location = root.children[0].sourceCodeLocation;

      expect(location).toBeTypeOf('object');
      expect(location?.endOffset).toBe(12);
    });
  });
});
