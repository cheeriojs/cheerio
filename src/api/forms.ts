import { type AnyNode, type Element, isTag } from 'domhandler';
import type { Cheerio } from '../cheerio.js';
import { htmlUri } from '../constants.js';

/*
 * https://github.com/jquery/jquery/blob/2.1.3/src/manipulation/var/rcheckableType.js
 * https://github.com/jquery/jquery/blob/2.1.3/src/serialize.js
 */
const submittableTags = new Set(['input', 'select', 'textarea', 'keygen']);
const submittableSelector = [...submittableTags].join(',');
const r20 = /%20/g;
const rCRLF = /\r?\n/g;

/**
 * Check whether an element is in the HTML namespace. Elements without a
 * namespace (htmlparser2) count as HTML.
 *
 * @private
 * @param elem - The element.
 * @returns Whether the element is an HTML element.
 */
function isHtml(elem: Element): boolean {
  return (elem.namespace ?? htmlUri) === htmlUri;
}

/**
 * Get the controls that a form owns, in tree order, following the HTML form
 * owner rules: a control with a `form` attribute belongs to the first
 * element in tree order with that ID, if it is an HTML form, and to no form
 * otherwise (there is no fallback to the ancestor form); a control without
 * one belongs to its nearest HTML form ancestor. Controls associated with
 * the form through the `form` attribute may live outside it, so the whole
 * tree is searched when the form has an ID they could reference.
 *
 * @private
 * @param form - The form.
 * @returns The controls of the form.
 */
function getFormControls(form: Element): Element[] {
  let root: AnyNode = form;
  if (form.attribs['id']) {
    while (root.parent) {
      root = root.parent;
    }
  }

  const firstById = new Map<string, Element>();
  const candidates: { node: Element; ancestorForm: Element | null }[] = [];
  const stack: { node: AnyNode; ancestorForm: Element | null }[] = [
    { node: root, ancestorForm: null },
  ];

  for (let entry = stack.pop(); entry !== undefined; entry = stack.pop()) {
    const { node, ancestorForm } = entry;
    let childAncestorForm = ancestorForm;

    if (isTag(node)) {
      const { id } = node.attribs;
      if (id && !firstById.has(id)) {
        firstById.set(id, node);
      }
      if (node.name === 'form' && isHtml(node)) {
        childAncestorForm = node;
      } else if (submittableTags.has(node.name)) {
        candidates.push({ node, ancestorForm });
      }
      // Template contents are in a separate tree and own no controls here.
      if (node.name === 'template') {
        continue;
      }
    }

    if ('children' in node) {
      const { children } = node;
      for (let i = children.length - 1; i >= 0; i--) {
        const child = children[i];
        /*
         * Elements and the root only, which also skips parse5's template
         * Document and text nodes.
         */
        if (isTag(child) || 'children' in child) {
          stack.push({ node: child, ancestorForm: childAncestorForm });
        }
      }
    }
  }

  return candidates
    .filter(({ node, ancestorForm }) => {
      const ownerId = node.attribs['form'];
      if (ownerId === undefined) {
        return ancestorForm === form;
      }
      const owner = ownerId ? firstById.get(ownerId) : undefined;
      return owner === form;
    })
    .map(({ node }) => node);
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
 * When a form is selected, the controls it owns are serialized: its
 * descendants, except those that name another form with the `form`
 * attribute, plus controls outside it that name it with that attribute.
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
