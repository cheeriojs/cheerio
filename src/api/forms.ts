import {
  type AnyNode,
  type Document,
  type Element,
  isDocument,
  isTag,
} from 'domhandler';

import type { Cheerio } from '../cheerio.js';
import { isHtmlElement } from '../constants.js';

/*
 * https://github.com/jquery/jquery/blob/2.1.3/src/manipulation/var/rcheckableType.js
 * https://github.com/jquery/jquery/blob/2.1.3/src/serialize.js
 */
const submittableTags = new Set(['input', 'select', 'textarea', 'keygen']);
const submittableSelector = [...submittableTags].join(',');
const r20 = /%20/gu;
const rCRLF = /\r\n|[\r\n]/gu;

/**
 * Check whether a node is an HTML `<template>`. Its contents are a tree of their
 * own. They are below a Document with parse5, and directly below it otherwise.
 *
 * @private
 * @param node - The node.
 * @returns Whether the node is a template.
 */
function isTemplate(node: AnyNode): boolean {
  return isTag(node) && node.name === 'template' && isHtmlElement(node);
}

/**
 * Get the controls that the selected HTML forms own, in tree order. In a
 * document, a control with a `form` attribute belongs to the first element with
 * that ID, if that is an HTML form. Other controls belong to their nearest HTML
 * form ancestor.
 *
 * @private
 * @param nodes - The selected nodes.
 * @returns The controls of each HTML form among the nodes.
 */
function getFormControls(
  nodes: Iterable<AnyNode>,
): Map<Element, Element[] | undefined> {
  const controls = new Map<Element, Element[] | undefined>();
  const ids = new Set<string>();
  for (const node of nodes) {
    if (isTag(node) && node.name === 'form' && isHtmlElement(node)) {
      controls.set(node, undefined);
      if (node.attribs['id']) ids.add(node.attribs['id']);
    }
  }
  // One walk finds the controls of all selected forms in its tree.
  for (const [form, found] of controls) {
    if (!found) findControls(form, controls, ids);
  }
  return controls;
}

/**
 * Walk the document of a form, or only the form if no selected form can own
 * controls elsewhere, and set the controls of every selected form on the way.
 *
 * @private
 * @param form - The form.
 * @param controls - Has the selected forms as keys, and receives their controls.
 * @param ids - The IDs of the selected forms.
 */
// oxlint-disable-next-line max-statements -- One walk over the document whose steps share all of this state.
function findControls(
  form: Element,
  controls: Map<Element, Element[] | undefined>,
  ids: Set<string>,
): void {
  // Browsers ignore `form` attributes in removed elements and in templates.
  let root: AnyNode = form;
  while (root.parent && !isTemplate(root)) root = root.parent;
  const document = isDocument(root) ? root : undefined;

  const firstById = new Map<string, Element>();
  // An ID can be named before its element, so owners are looked up at the end.
  const owners: [control: Element, owner: Element | string][] = [];
  // The nearest form, if it is selected. A stack entry restores the one around it.
  let nearest: Element | undefined;
  const stack: (Element | Document | { outer: Element | undefined })[] = [
    document && ids.size > 0 ? document : form,
  ];

  for (let node = stack.pop(); node; node = stack.pop()) {
    if ('outer' in node) {
      nearest = node.outer;
      continue;
    }
    if (isTag(node)) {
      const { name, attribs } = node;
      const { id } = attribs;
      if (ids.has(id) && !firstById.has(id)) firstById.set(id, node);
      if (submittableTags.has(name)) {
        const owner = (document ? attribs['form'] : undefined) ?? nearest;
        if (owner !== undefined && isHtmlElement(node)) {
          owners.push([node, owner]);
        }
      } else if (name === 'form' && isHtmlElement(node)) {
        const selected = controls.has(node) ? node : undefined;
        if (selected) {
          // Walked before. Its contents belong to it, or to forms inside it.
          if (controls.get(selected)) continue;
          controls.set(selected, []);
        }
        if (selected !== nearest) {
          stack.push({ outer: nearest });
          nearest = selected;
        }
      } else if (isTemplate(node)) {
        continue;
      }
    }
    const { children } = node;
    for (let i = children.length - 1; i >= 0; i--) {
      const child = children[i];
      if (isTag(child) || isDocument(child)) stack.push(child);
    }
  }

  for (const [control, owner] of owners) {
    const form = typeof owner === 'string' ? firstById.get(owner) : owner;
    if (form) controls.get(form)?.push(control);
  }
}

/**
 * Checks whether an element is disabled through an ancestor
 * `<fieldset disabled>`. Browsers don't submit form controls inside a disabled
 * fieldset, unless the control is placed inside the fieldset's first `<legend>`
 * child.
 *
 * @private
 * @param elem - Element to check.
 * @returns Whether the element is disabled via a fieldset.
 */
function isDisabledViaFieldset(elem: AnyNode): boolean {
  for (
    let child: AnyNode = elem, { parent } = elem;
    parent;
    child = parent, { parent } = parent
  ) {
    if (
      isTag(parent) &&
      parent.name === 'fieldset' &&
      Object.hasOwn(parent.attribs, 'disabled')
    ) {
      const legend = parent.children.find(
        (sibling) => isTag(sibling) && sibling.name === 'legend',
      );

      if (child !== legend) return true;
    }
  }

  return false;
}

/**
 * Encode a set of form elements as a string for submission.
 *
 * @category Forms
 * @example
 *
 * ```js
 * $('<form><input name="foo" value="bar" /></form>').serialize();
 * //=> 'foo=bar'
 * ```
 *
 * @returns The serialized form.
 * @see {@link https://api.jquery.com/serialize/}
 */
export function serialize<T extends AnyNode>(this: Cheerio<T>): string {
  // Convert form elements into name/value objects
  const arr = this.serializeArray();

  // Serialize each element into a key/value string
  const retArr = arr.map(
    (data) =>
      `${encodeURIComponent(data.name)}=${encodeURIComponent(data.value)}`,
  );

  // Return the resulting serialization
  return retArr.join('&').replace(r20, '+');
}

/**
 * Encode a set of form elements as an array of names and values.
 * When a form is selected, controls elsewhere in the document that name it with
 * the `form` attribute are serialized with it, and a control inside it that
 * names another form is not.
 *
 * @category Forms
 * @example
 *
 * ```js
 * $('<form><input name="foo" value="bar" /></form>').serializeArray();
 * //=> [ { name: 'foo', value: 'bar' } ]
 * ```
 *
 * @returns The serialized form.
 * @see {@link https://api.jquery.com/serializeArray/}
 */
export function serializeArray<T extends AnyNode>(
  this: Cheerio<T>,
): {
  name: string;
  value: string;
}[] {
  const controls = this.options.xmlMode ? undefined : getFormControls(this);
  // Resolve all form elements from either forms or collections of form elements
  return this.map((_, elem) => {
    if (isTag(elem) && elem.name === 'form') {
      // XML has no form owners: a form's controls are its descendants.
      return controls
        ? (controls.get(elem) ?? [])
        : this._make(elem).find(submittableSelector).toArray();
    }
    return this._make(elem).filter(submittableSelector).toArray();
  })
    .filter(
      // Verify elements have a name (`attr.name`) and are not disabled (`:enabled`)
      '[name!=""]:enabled' +
        // And cannot be clicked (`[type=submit]`) or are used in `x-www-form-urlencoded` (`[type=file]`)
        ':not(:submit, :button, :image, :reset, :file)' +
        // And are either checked/don't have a checkable state
        ':matches([checked], :not(:checkbox, :radio))',
      // Convert each of the elements to its value(s)
    )
    .map<
      AnyNode,
      {
        name: string;
        value: string;
      }
    >((_, elem) => {
      const $elem = this._make(elem);
      const name = $elem.attr('name');
      if (!name) return [];
      // Skip controls that browsers disable through a `<fieldset disabled>`
      if (isDisabledViaFieldset(elem)) return [];
      // If there is no value set (e.g. `undefined`, `null`), then default value to empty
      const value = $elem.val() ?? '';

      // If we have an array of values (e.g. `<select multiple>`), return an array of key/value pairs
      if (Array.isArray(value)) {
        return value.map((val) =>
          /*
           * We trim replace any line endings (e.g. `\r` or `\r\n` with `\r\n`) to guarantee consistency across platforms
           * These can occur inside of `<textarea>'s`
           */
          ({ name, value: val.replace(rCRLF, '\r\n') }),
        );
      }
      // Otherwise (e.g. `<input type="text">`, return only one key/value pair
      return { name, value: value.replace(rCRLF, '\r\n') };
    })
    .toArray();
}
