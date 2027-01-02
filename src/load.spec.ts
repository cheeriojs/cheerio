import { parseDocument } from 'htmlparser2';
import { describe, expect, it } from 'vitest';

import { load } from './index.js';

describe('.load', () => {
  it('preserves the name of a doctype from an htmlparser2 document', () => {
    const $ = load(parseDocument('<!DOCTYPE html><html></html>', {}));

    expect($.html()).toBe('<!DOCTYPE html><html></html>');
  });

  it('(nodes) : should reuse a document supplied in an array', () => {
    const previous = load(
      '<html><head></head><body><p id="probe">Hello</p></body></html>',
    );
    const root = previous.root()[0];
    const html = previous('html')[0];
    const $ = load(previous.root().get());

    expect($('html')).toHaveLength(1);
    expect($('#probe').text()).toBe('Hello');
    expect($.root()[0]).toBe(root);
    expect(root.parent).toBeNull();
    expect(html.parent).toBe(root);
  });

  it.each(['hello', 'a < b & c', ''])(
    '(node) : should accept a CDATA node containing %j',
    (content) => {
      const $ = load(`<root><![CDATA[${content}]]></root>`, {
        xmlMode: true,
      });
      const node = $('root').contents()[0];
      const $node = $(node);

      expect($node).toHaveLength(1);
      expect($node[0]).toBe(node);
      expect($node.text()).toBe(content);
      expect($node.parent()[0]).toBe($('root')[0]);
    },
  );

  it('(node) : should wrap CDATA nodes while iterating over XML contents', () => {
    const $ = load(
      '<root>before<![CDATA[a < b]]><child>inside</child>after</root>',
      { xmlMode: true },
    );
    const texts: string[] = [];

    $('root')
      .contents()
      .each(function () {
        texts.push($(this).text());
      });

    expect(texts).toEqual(['before', 'a < b', 'inside', 'after']);
  });

  it('(html) : should retain original root after creating a new node', () => {
    const $ = load('<body><ul id="fruits"></ul></body>');
    expect($('body')).toHaveLength(1);
    $('<script>');
    expect($('body')).toHaveLength(1);
  });

  it('uses the loaded document for selections derived from another root', () => {
    const $ = load('<main/>');
    const selection = $('<item/>', null, load('<other/>').root());
    const derived = selection.eq(0);

    expect(derived._root?.toArray()).toStrictEqual([$.root()[0]]);
    expect(derived.end()).toBe(selection);
  });

  it('keeps selection options when the supplied root has different options', () => {
    const $ = load('<main/>');
    const initial = $('main').eq(0);
    const selection = $('<item/>', null, $.root(), { xml: true });
    const derived = selection.eq(0);

    expect(derived.toString()).toBe('<item/>');
    expect(initial._root?.options).toBe(initial.options);
    expect(derived._root?.options).toBe(selection.options);
    expect(derived.end()).toBe(selection);
  });

  it('keeps derived roots separate from rendered stack selections', () => {
    const $ = load('<main><item/></main>');
    const selection = $('item');
    const derived = selection.eq(0);
    selection.end().toString();

    expect(derived._root?.toArray()).toStrictEqual([$.root()[0]]);
    expect(derived.end()).toBe(selection);
  });

  it('(html) : should handle lowercase tag options', () => {
    const $ = load('<BODY><ul id="fruits"></ul></BODY>', {
      xml: { lowerCaseTags: true },
    });
    expect($.html()).toBe('<body><ul id="fruits"/></body>');
  });

  it('(html) : should handle xml tag option', () => {
    const $ = load('<body><script><foo></script></body>', {
      xml: true,
    });
    expect($('script')[0].children[0].type).toBe('tag');
  });

  it('(buffer) : should accept a buffer', () => {
    const html = '<html><head></head><body>foo</body></html>';
    const $html = load(Buffer.from(html));
    expect($html.html()).toBe(html);
  });

  it('should parse a string as HTML with `xml: false` after loading XML', () => {
    const $ = load('', { xml: true });
    const $a = $('<a><br/><B/></a>', null, undefined, { xml: false });
    expect($a.toString()).toBe('<a><br><b></b></a>');
  });
});
