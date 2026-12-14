import { type AnyNode, type Element, isDocument, isTag } from 'domhandler';
import type { Cheerio } from '../cheerio.js';

/*
 * https://github.com/jquery/jquery/blob/2.1.3/src/manipulation/var/rcheckableType.js
 * https://github.com/jquery/jquery/blob/2.1.3/src/serialize.js
 */
const submittableTags = new Set(['input', 'select', 'textarea', 'keygen']);
const submittableSelector = [...submittableTags].join(',');
const htmlNamespace = 'http://www.w3.org/1999/xhtml';
const r20 = /%20/g;
const rCRLF = /\r?\n/g;
const exitTargetForm = Symbol('exitTargetForm');
const exitNestedForm = Symbol('exitNestedForm');

/**
 * Check whether an element is in the HTML namespace. Elements without a
 * namespace (htmlparser2) count as HTML.
 *
 * @private
 * @param elem - The element.
 * @returns Whether the element is an HTML element.
 */
function isHtml(elem: Element): boolean {
  return (elem.namespace ?? htmlNamespace) === htmlNamespace;
}

/**
 * Push an element's tag children in reverse document order so a pop-based
 * pre-order traversal visits them first-to-last and skips parse5's `<template>`
 * document fragments.
 *
 * @private
 * @param stack - Traversal stack.
 * @param node - Parent node whose tag children should be queued.
 */
function pushTagChildren(stack: unknown[], node: AnyNode): void {
  if (!('children' in node)) return;
  const { children } = node;
  for (let i = children.length - 1; i >= 0; i--) {
    const child = children[i];
    if (isTag(child)) {
      stack.push(child);
    }
  }
}

/**
 * Walk up from a form to its owning document or `<template>` fragment root.
 *
 * @private
 * @param form - Form element.
 * @returns Nearest document root or outermost ancestor element.
 */
function getTreeRoot(form: Element): AnyNode {
  let root: AnyNode = form;
  // Stop at the nearest document/fragment boundary (e.g. `<template>` contents).
  while (!isDocument(root) && root.parent) {
    root = root.parent;
  }
  return root;
}

/**
 * Check whether `form` is the first element in `root` with ID `id`.
 *
 * @private
 * @param root - Document or fragment root to search in tree order.
 * @param form - Candidate form element.
 * @param id - Non-empty ID attribute value.
 * @returns True if the first element bearing `id` is `form`.
 */
function isFirstElementWithId(
  root: AnyNode,
  form: Element,
  id: string,
): boolean {
  const stack: Element[] = isTag(root) ? [root] : [];
  if (stack.length === 0) {
    pushTagChildren(stack, root);
  }

  for (let node = stack.pop(); node !== undefined; node = stack.pop()) {
    if (node.attribs['id'] === id) {
      return node === form;
    }
    pushTagChildren(stack, node);
  }
  return false;
}

/**
 * Get the controls owned by a form, in document tree order. A control with a
 * `form` attribute belongs to the form if that ID resolves to the form; other
 * controls belong to their nearest HTML form ancestor.
 *
 * @private
 * @param form - The form.
 * @returns The controls of the form.
 */
function getFormControls(form: Element): Element[] {
  const { id } = form.attribs;
  const root = id ? getTreeRoot(form) : form;
  const acceptsFormAttr = Boolean(id) && isFirstElementWithId(root, form, id);
  const controls: Element[] = [];
  const stack: (Element | typeof exitTargetForm | typeof exitNestedForm)[] = [];

  if (acceptsFormAttr && !isTag(root)) {
    pushTagChildren(stack, root);
  } else {
    stack.push(acceptsFormAttr ? (root as Element) : form);
  }

  let insideTarget = false;
  let insideNestedForm = false;

  for (let item = stack.pop(); item !== undefined; item = stack.pop()) {
    if (item === exitTargetForm) {
      insideTarget = false;
      continue;
    }
    if (item === exitNestedForm) {
      insideNestedForm = false;
      continue;
    }
    if (item === form) {
      insideTarget = true;
      stack.push(exitTargetForm);
    } else {
      const { name } = item;
      if (name === 'form' && isHtml(item)) {
        if (insideTarget && !insideNestedForm) {
          insideNestedForm = true;
          stack.push(exitNestedForm);
        }
      } else if (submittableTags.has(name) && isHtml(item)) {
        const owner = item.attribs['form'];
        if (
          owner === undefined
            ? insideTarget && !insideNestedForm
            : acceptsFormAttr && owner === id
        ) {
          controls.push(item);
        }
      }
    }
    pushTagChildren(stack, item);
  }
  return controls;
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
 * When a form is selected, controls associated via the `form` attribute are
 * resolved according to HTML form ownership rules.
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
  // Resolve all form elements from either forms or collections of form elements
  return this.map((_, elem) => {
    if (isTag(elem) && elem.name === 'form') {
      // XML has no form owners: a form's controls are its descendants.
      if (this.options.xmlMode) {
        return this._make(elem).find(submittableSelector).toArray();
      }
      return isHtml(elem) ? getFormControls(elem) : [];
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
