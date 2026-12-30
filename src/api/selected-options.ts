/**
 * The options that make up the value of a select.
 *
 * @module cheerio/selected-options
 */

import { type AnyNode, type Element, isTag } from 'domhandler';
import { hasAttrib } from 'domutils';

import { isHtmlElement } from '../constants.js';
import { text } from '../static.js';

// Elements whose options do not belong to the select around them.
const rListBoundary = /^(?:datalist|hr|select|template)$/;

interface ListedOption {
  option: Element;
  isEnabled: boolean;
}

/**
 * Finds the options that belong to a select, including disabled ones.
 *
 * @param select - The select.
 * @returns The options in document order, each with whether it is enabled.
 */
function listOptions(select: Element): ListedOption[] {
  const options: ListedOption[] = [];
  /*
   * An optgroup goes back on the stack below its children, so meeting it
   * again closes it. An optgroup inside another is not in the list.
   */
  let group: Element | undefined;
  const stack: AnyNode[] = [select];
  for (let node = stack.pop(); node; node = stack.pop()) {
    if (!isTag(node)) continue;
    if (node === group) {
      group = undefined;
    } else if (node.name === 'option' && isHtmlElement(node)) {
      const isDisabled =
        hasAttrib(node, 'disabled') || (group && hasAttrib(group, 'disabled'));
      options.push({ option: node, isEnabled: !isDisabled });
    } else if (
      node === select ||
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
  return options;
}

/**
 * Lists the enabled options that are selected, or the one that a select shows
 * by default.
 *
 * @param select - The select.
 * @returns The options.
 */
export function selectedOptions(select: Element): Element[] {
  const { multiple, size } = select.attribs;
  let chosen: Element[] | undefined;
  let firstEnabled: Element | undefined;
  for (const { option, isEnabled } of listOptions(select)) {
    if (hasAttrib(option, 'selected')) {
      // The last selected option of a single select wins, even if disabled.
      if (!chosen || multiple === undefined) chosen = [];
      if (isEnabled) chosen.push(option);
    } else if (isEnabled) {
      firstEnabled ??= option;
    }
  }

  // A single select with a one-row display defaults to an option.
  // oxlint-disable-next-line unicorn/prefer-number-coercion -- HTML reads the leading digits of `size`.
  const hasDefault = multiple === undefined && !(Number.parseInt(size, 10) > 1);
  return chosen ?? (firstEnabled && hasDefault ? [firstEnabled] : []);
}

/**
 * Selects the options with the given values, or only the first of them in a
 * single select, and deselects the others. An array leaves a single select as
 * it is.
 *
 * @param select - The select.
 * @param value - The value or values.
 */
export function setSelected(select: Element, value: string | string[]): void {
  const isSingle = select.attribs['multiple'] === undefined;
  if (isSingle && typeof value === 'object') return;

  // Coerce to strings, so numbers passed from JavaScript still match.
  const values =
    typeof value === 'object' ? value.map(String) : [String(value)];
  let canSelect = true;
  for (const { option } of listOptions(select)) {
    // Without a `value` attribute, an option's value is its text.
    if (
      canSelect &&
      values.includes(option.attribs['value'] ?? text(option.children))
    ) {
      option.attribs['selected'] = '';
      canSelect = !isSingle;
    } else {
      delete option.attribs['selected'];
    }
  }
}
