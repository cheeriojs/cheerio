/**
 * Support for selectors in `has()`.
 *
 * @module cheerio/has
 */

import * as select from 'cheerio-select';
import { parse, SelectorType } from 'css-what';
import type { AnyNode } from 'domhandler';

import type { Cheerio } from '../cheerio.js';

/**
 * Selectors that may mean something else as the argument of `:has()`: blank ones,
 * those with a sibling combinator, and those where a `)` comes before a `(` or a
 * `\`, as it could end the argument.
 */
const reNeedsParse = /^\s*$|[+~]|\)[^()]*[(\\]/;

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
 * @returns All nodes above the matches.
 */
function findContaining(
  selection: Cheerio<AnyNode>,
  selector: string,
): Set<AnyNode> {
  const context = selection.toArray();
  const scope = new Set(context);
  // `includes` is how css-select asks whether an element is a `:scope`: every
  // element of the selection is one. A nested `:has()` has its own.
  context.includes = (node) => scope.has(node);

  const above = new Set<AnyNode>();
  for (const node of scope) addAncestors(node, above);
  const roots = [...scope, ...above].filter((node) => !node.parent);

  const matches = select.select(selector, roots, {
    ...selection.options,
    context,
  });

  const containing = new Set<AnyNode>();
  for (const match of matches) addAncestors(match, containing);
  return containing;
}

/**
 * Adds the ancestors of a node to a set. Stops at one that is in the set, as
 * those above it are too.
 *
 * @param node - Node to start above.
 * @param ancestors - Set to add to.
 */
function addAncestors(node: AnyNode, ancestors: Set<AnyNode>): void {
  let { parent } = node;
  while (parent && !ancestors.has(parent)) {
    ancestors.add(parent);
    ({ parent } = parent);
  }
}
