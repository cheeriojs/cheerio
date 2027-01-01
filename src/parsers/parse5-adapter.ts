import {
  type AnyNode,
  type Document,
  Element,
  isDocument,
  isTag,
  type ParentNode,
} from 'domhandler';
import {
  html,
  parse as parseDocument,
  parseFragment,
  serializeOuter,
} from 'parse5';
import { adapter as htmlparser2Adapter } from 'parse5-htmlparser2-tree-adapter';

import type { InternalOptions } from '../options.js';

// What elements without a `namespace` are, noted for the whole path to the root.
// As in a browser, moving keeps it.
const languages = new WeakMap<Element, string>();

/**
 * Tell whether an element that htmlparser2 built is HTML, SVG or MathML. Only
 * parse5 notes this on its elements.
 *
 * @param element - The element.
 * @returns The value that parse5 would give `element.namespace`.
 */
function getLanguage(element: Element): string {
  const path: Element[] = [];
  let language: string | undefined;
  let node: ParentNode | null = element;
  while (!language && node && isTag(node)) {
    path.push(node);
    language = node.namespace ?? languages.get(node);
    if (node.name === 'svg') language ??= html.NS.SVG;
    if (node.name === 'math') language ??= html.NS.MATHML;
    node = node.parent;
    // SVG embeds HTML in this element.
    if (node && isTag(node) && /^foreignobject$/iu.test(node.name)) break;
  }
  language ??= html.NS.HTML;
  for (const each of path) languages.set(each, language);
  return language;
}

/**
 * Parse the content with `parse5` in the context of the given `ParentNode`.
 *
 * @param content - The content to parse.
 * @param options - A set of options to use to parse.
 * @param isDocument - Whether to parse the content as a full HTML document.
 * @param context - The context in which to parse the content.
 * @returns The parsed content.
 */
export function parseWithParse5(
  content: string,
  options: InternalOptions,
  isDocument: boolean,
  context: ParentNode | null,
): Document {
  options.treeAdapter ??= htmlparser2Adapter;

  // Another adapter may know its nodes by identity, so it gets the original.
  if (context && options.treeAdapter === htmlparser2Adapter) {
    if (!isTag(context)) {
      // Documents and template contents parse the markup as `append()` does.
      context = null;
    } else if (!context.namespace) {
      const { name, attribs } = context;
      const namespace = getLanguage(context);
      context = Object.assign(new Element(name, attribs), { namespace });
    }
  }

  if (options.scriptingEnabled !== false) {
    options.scriptingEnabled = true;
  }

  return isDocument
    ? parseDocument(content, options)
    : parseFragment(context, content, options);
}

const renderOpts = { treeAdapter: htmlparser2Adapter };

/**
 * Renders the given DOM tree with `parse5` and returns the result as a string.
 *
 * @param dom - The DOM tree to render.
 * @returns The rendered document.
 */
export function renderWithParse5(dom: AnyNode | ArrayLike<AnyNode>): string {
  const nodes = 'length' in dom ? dom : [dom];
  let result = '';
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index];
    if (isDocument(node)) {
      // A document renders as its children, nested documents included.
      const stack: AnyNode[] = [node];
      for (let next = stack.pop(); next; next = stack.pop()) {
        if (isDocument(next)) {
          const { children } = next;
          for (let child = children.length - 1; child >= 0; child -= 1) {
            stack.push(children[child]);
          }
        } else {
          result += serializeOuter(next, renderOpts);
        }
      }
      continue;
    }
    result += serializeOuter(node, renderOpts);
  }

  return result;
}
