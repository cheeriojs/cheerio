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
const exitForm = Symbol('exitForm');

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
 * Check whether a root node is parse5's isolated `<template>` content fragment
 * (`Document` / `root` whose parent is an HTML `<template>` element).
 *
 * @private
 * @param node - Candidate root node.
 * @returns Whether `node` is a `<template>` content fragment root.
 */
function isTemplateContentRoot(node: AnyNode): boolean {
  return (
    isDocument(node) &&
    node.parent !== null &&
    isTag(node.parent) &&
    node.parent.name === 'template' &&
    isHtml(node.parent)
  );
}

/**
 * Push an element's tag children in reverse document order so a pop-based
 * pre-order traversal visits them first-to-last, descending through nested
 * non-template `Document` nodes (e.g. inserted loaded roots) while skipping
 * parse5's `<template>` content fragments.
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
    if (isTag(child) || (isDocument(child) && !isTemplateContentRoot(child))) {
      stack.push(child);
    }
  }
}

/**
 * Walk up from a form to its owning outermost `Document`, `<template>` content
 * fragment root, or detached subtree root.
 *
 * @private
 * @param form - Form element.
 * @returns Nearest owning document/template root or outermost ancestor element.
 */
function getTreeRoot(form: Element): AnyNode {
  let root: AnyNode = form;
  /*
   * Walk past nested non-template Documents (e.g. inserted loaded roots),
   * stopping only at `<template>` content boundaries or the outermost root.
   */
  while (!isTemplateContentRoot(root) && root.parent) {
    root = root.parent;
  }
  return root;
}

/**
 * Check whether a root node is a connected `Document` rather than parse5's
 * isolated `<template>` content fragment.
 *
 * @private
 * @param root - Candidate root node returned by `getTreeRoot`.
 * @returns Whether `root` is a connected document root.
 */
function isConnectedDocumentRoot(root: AnyNode): boolean {
  return isDocument(root) && !isTemplateContentRoot(root);
}

interface CandidateControl {
  elem: Element;
  owner: string | undefined;
  nearestForm: Element | undefined;
}

interface RootFormGroup {
  forms: Set<Element>;
  ids: Set<string>;
}

/**
 * Collect controls owned by a form solely through ancestor relationships,
 * walking only `form`'s subtree and stopping at nested HTML forms.
 *
 * @private
 * @param form - Form element.
 * @param isConnected - Whether the form's root is a `Document`.
 * @returns Descendant controls owned by `form` in document order.
 */
function getDescendantFormControls(
  form: Element,
  isConnected: boolean,
): Element[] {
  const controls: Element[] = [];
  const stack: AnyNode[] = [];
  pushTagChildren(stack, form);

  for (let item = stack.pop(); item !== undefined; item = stack.pop()) {
    if (isDocument(item)) {
      pushTagChildren(stack, item);
      continue;
    }
    if (!isTag(item)) {
      continue;
    }
    const { name } = item;
    if (name === 'form' && isHtml(item)) {
      continue;
    }
    if (
      submittableTags.has(name) &&
      isHtml(item) &&
      // Connected controls with a `form` attribute never fall back to ancestors.
      (!isConnected || item.attribs['form'] === undefined)
    ) {
      controls.push(item);
    }
    pushTagChildren(stack, item);
  }
  return controls;
}

/**
 * Resolve form controls for all selected forms under a single `Document` root
 * in one pre-order traversal, avoiding repeated document walks.
 *
 * @private
 * @param root - Document root containing `targetForms`.
 * @param targetForms - Selected HTML form elements in `root`.
 * @param targetIds - Non-empty `id` values present on `targetForms`.
 * @returns Map from each target form to its owned controls in document order.
 */
function collectDocumentFormControls(
  root: AnyNode,
  targetForms: Set<Element>,
  targetIds: Set<string>,
): Map<Element, Element[]> {
  const firstById = new Map<string, Element>();
  const candidates: CandidateControl[] = [];
  const formStack: Element[] = [];
  const stack: (AnyNode | typeof exitForm)[] = isTag(root) ? [root] : [];

  if (stack.length === 0) {
    pushTagChildren(stack, root);
  }

  for (let item = stack.pop(); item !== undefined; item = stack.pop()) {
    if (item === exitForm) {
      formStack.pop();
      continue;
    }
    if (isDocument(item)) {
      pushTagChildren(stack, item);
      continue;
    }
    if (!isTag(item)) {
      continue;
    }

    const itemId = item.attribs['id'];
    if (itemId && targetIds.has(itemId) && !firstById.has(itemId)) {
      firstById.set(itemId, item);
    }

    const { name } = item;
    if (name === 'form' && isHtml(item)) {
      formStack.push(item);
      stack.push(exitForm);
    } else if (submittableTags.has(name) && isHtml(item)) {
      const owner = item.attribs['form'];
      if (owner === undefined) {
        const nearestForm = formStack[formStack.length - 1];
        if (nearestForm !== undefined && targetForms.has(nearestForm)) {
          candidates.push({ elem: item, owner: undefined, nearestForm });
        }
      } else if (owner !== '' && targetIds.has(owner)) {
        candidates.push({ elem: item, owner, nearestForm: undefined });
      }
    }

    pushTagChildren(stack, item);
  }

  const controlsByForm = new Map<Element, Element[]>();
  for (const form of targetForms) {
    controlsByForm.set(form, []);
  }

  for (const candidate of candidates) {
    const form =
      candidate.owner === undefined
        ? candidate.nearestForm
        : firstById.get(candidate.owner);
    if (form !== undefined) {
      controlsByForm.get(form)?.push(candidate.elem);
    }
  }

  return controlsByForm;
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
  let controlsByForm: Map<Element, Element[]> | undefined;
  if (!this.options.xmlMode) {
    const groups = new Map<AnyNode, RootFormGroup>();
    for (let i = 0; i < this.length; i++) {
      const elem = this[i];
      if (!isTag(elem) || elem.name !== 'form' || !isHtml(elem)) continue;
      const root = getTreeRoot(elem);
      if (!isConnectedDocumentRoot(root)) continue;
      let group = groups.get(root);
      if (!group) {
        group = { forms: new Set(), ids: new Set() };
        groups.set(root, group);
      }
      group.forms.add(elem);
      const { id } = elem.attribs;
      if (id) group.ids.add(id);
    }

    for (const [root, group] of groups) {
      if (group.ids.size === 0) continue;
      const collected = collectDocumentFormControls(
        root,
        group.forms,
        group.ids,
      );
      if (controlsByForm) {
        for (const [form, ctrls] of collected) {
          controlsByForm.set(form, ctrls);
        }
      } else {
        controlsByForm = collected;
      }
    }
  }

  // Resolve all form elements from either forms or collections of form elements
  return this.map((_, elem) => {
    if (isTag(elem) && elem.name === 'form') {
      // XML has no form owners: a form's controls are its descendants.
      if (this.options.xmlMode) {
        return this._make(elem).find(submittableSelector).toArray();
      }
      if (!isHtml(elem)) return [];
      return (
        controlsByForm?.get(elem) ??
        getDescendantFormControls(
          elem,
          isConnectedDocumentRoot(getTreeRoot(elem)),
        )
      );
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
