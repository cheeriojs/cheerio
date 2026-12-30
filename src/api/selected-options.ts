/**
 * The options that make up the value of a select.
 *
 * @module cheerio/selected-options
 */

import { type AnyNode, type Element, isTag } from 'domhandler';
import { hasAttrib } from 'domutils';

import { isHtmlElement } from '../constants.js';

// Elements whose options do not belong to the select around them.
const rListBoundary = /^(?:datalist|hr|select|template)$/;

/**
 * Lists the enabled options that are selected, or the one that a select shows
 * by default.
 *
 * @param element - The select.
 * @returns The options.
 */
export function selectedOptions(element: Element): Element[] {
  const { multiple, size } = element.attribs;
  let chosen: Element[] | undefined;
  let firstEnabled: Element | undefined;
  /*
   * An optgroup goes back on the stack below its children, so meeting it
   * again closes it. An optgroup inside another is not in the list.
   */
  let group: Element | undefined;
  const stack: AnyNode[] = [element];
  for (let node = stack.pop(); node; node = stack.pop()) {
    if (!isTag(node)) continue;
    if (node === group) {
      group = undefined;
    } else if (node.name === 'option' && isHtmlElement(node)) {
      const isEnabled = !(
        hasAttrib(node, 'disabled') ||
        (group && hasAttrib(group, 'disabled'))
      );
      if (hasAttrib(node, 'selected')) {
        // The last selected option of a single select wins, even if disabled.
        if (!chosen || multiple === undefined) chosen = [];
        if (isEnabled) chosen.push(node);
      } else if (isEnabled) {
        firstEnabled ??= node;
      }
    } else if (
      node === element ||
      (node.name === 'optgroup' ? !group : !rListBoundary.test(node.name))
    ) {
      if (node.name === 'optgroup') {
        group = node;
        stack.push(node);
      }
      for (let i = node.children.length - 1; i >= 0; i--) {
        stack.push(node.children[i]);
      }
    }
  }

  // A single select with a one-row display defaults to an option.
  // oxlint-disable-next-line unicorn/prefer-number-coercion -- HTML reads the leading digits of `size`.
  const hasDefault = multiple === undefined && !(Number.parseInt(size, 10) > 1);
  return chosen ?? (firstEnabled && hasDefault ? [firstEnabled] : []);
}
