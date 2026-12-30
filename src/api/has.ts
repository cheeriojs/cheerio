/**
 * Support for selectors in `has()`.
 *
 * @module cheerio/has
 */

import * as select from 'cheerio-select';
import { parse, SelectorType } from 'css-what';
import { type AnyNode, Document } from 'domhandler';

import type { Cheerio } from '../cheerio.js';

/* oxlint-disable typescript/no-unsafe-class-instance-assignment, typescript/no-unsafe-enum-assignment -- Cheerio-select 2 types nodes with domhandler 5's classes and enum. They match ours structurally. */

/**
 * Selectors that may mean something else as the argument of `:has()`: blank ones,
 * those with a sibling combinator, and those where a `)` comes before a `(` or a
 * `\`, as it could end the argument.
 */
const reNeedsParse = /^\s*$|[+~]|\)[^()]*[(\\]/u;

/**
 * Creates a filter for the elements that have a descendant matching a selector.
 *
 * @param selection - Selection to filter. A leading `+` or `~` starts at any of
 *   its elements, as in jQuery.
 * @param selector - Selector for the descendants.
 * @returns A selector or a function for `filter()`.
 */
export function hasFilter(
  selection: Cheerio<AnyNode>,
  selector: string,
): string | ((i: number, el: AnyNode) => boolean) {
  if (reNeedsParse.test(selector)) {
    const selectors = parse(selector);
    if (selectors.length === 0) return () => false;
    if (
      selectors.some(
        ([{ type }]) =>
          type === SelectorType.Adjacent || type === SelectorType.Sibling,
      )
    ) {
      const containing = findContaining(selection, selector);
      return (_, el) => containing.has(el);
    }
  }

  // `:has()` stops at the first match.
  return `:has(${selector})`;
}

/**
 * Collects the nodes that contain a match of a selector with a leading sibling
 * combinator. `:has(+ a)` would match the sibling, which is not a descendant.
 *
 * @param selection - Selection the selector is relative to.
 * @param selector - Selector to match.
 * @returns The nodes above the matches inside the selection.
 */
function findContaining(
  selection: Cheerio<AnyNode>,
  selector: string,
): Set<AnyNode> {
  const context = selection.toArray();
  const scope = new Set<AnyNode | undefined>(context);
  // `includes` is how css-select asks whether an element is a `:scope`: every
  // element of the selection is one. A nested `:has()` has its own.
  context.includes = (node) => scope.has(node);

  // A match counts only inside a selected element, so the search starts at the
  // selected elements that no other one contains. They go into a document, as
  // cheerio-select compares all roots of a list with each other.
  const outermost = [...scope].filter((node): node is AnyNode => {
    if (node === undefined) return false; // A hole in the selection.
    let { parent } = node;
    while (parent && !scope.has(parent)) ({ parent } = parent);
    return !parent;
  });

  const matches = select.select(selector, [new Document(outermost)], {
    ...selection.options,
    context,
  });

  const containing = new Set<AnyNode>();
  for (const match of matches) {
    let { parent } = match;
    // Those above a parent in the set are in it too.
    while (parent && !containing.has(parent)) {
      containing.add(parent);
      ({ parent } = parent);
    }
  }
  return containing;
}
