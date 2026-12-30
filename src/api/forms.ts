import { type AnyNode, type Element, isTag } from 'domhandler';

import type { Cheerio } from '../cheerio.js';
import { isHtmlElement } from '../constants.js';

/*
 * https://github.com/jquery/jquery/blob/2.1.3/src/manipulation/var/rcheckableType.js
 * https://github.com/jquery/jquery/blob/2.1.3/src/serialize.js
 */
const submittableTags = new Set(['input', 'select', 'textarea', 'keygen']);
const submittableSelector = [...submittableTags].join(',');
const r20 = /%20/g;
const rCRLF = /\r\n|[\r\n]/g;

/**
 * Get the controls inside a form that the form owns, in tree order. A control
 * with a `form` attribute belongs to the form if the attribute names the
 * form's ID; other controls belong to their nearest HTML form ancestor.
 *
 * @private
 * @param form - The form.
 * @returns The controls of the form.
 */
function getFormControls(form: Element): Element[] {
  const { id } = form.attribs;
  const controls: Element[] = [];
  // A null entry restores ownership after an outermost nested HTML form.
  const stack: (Element | null)[] = [form];
  let isOwned = true;

  for (let node = stack.pop(); node !== undefined; node = stack.pop()) {
    if (node === null) {
      isOwned = true;
      continue;
    }
    if (node !== form) {
      const { name } = node;
      if (name === 'form' && isHtmlElement(node)) {
        if (isOwned) {
          isOwned = false;
          stack.push(null);
        }
      } else if (submittableTags.has(name)) {
        const owner = node.attribs['form'];
        if (owner === undefined ? isOwned : owner !== '' && owner === id) {
          controls.push(node);
        }
      }
    }
    const { children } = node;
    for (let i = children.length - 1; i >= 0; i--) {
      const child = children[i];
      // Elements only, which also skips parse5's template Document.
      if (
        isTag(child) &&
        (child.children.length > 0 || submittableTags.has(child.name))
      ) {
        stack.push(child);
      }
    }
  }
  return controls;
}

/**
 * Create a check for controls that a disabled fieldset disables, which
 * `:enabled` does not look at. Controls inside the fieldset's first legend child
 * stay enabled. Results for ancestors are cached, so that checking many
 * controls visits each ancestor only once.
 *
 * @private
 * @returns A function that checks if a fieldset ancestor disables a node.
 * @see {@link https://html.spec.whatwg.org/multipage/form-elements.html#concept-fieldset-disabled}
 */
function createDisabledFieldsetCheck(): (node: AnyNode) => boolean {
  const disabledAncestors = new Map<AnyNode, boolean>();
  const firstLegends = new Map<Element, AnyNode | undefined>();

  function isDisablingParent(parent: AnyNode, child: AnyNode): boolean {
    if (
      !isTag(parent) ||
      parent.name !== 'fieldset' ||
      parent.attribs['disabled'] === undefined ||
      !isHtmlElement(parent)
    ) {
      return false;
    }
    if (!firstLegends.has(parent)) {
      firstLegends.set(
        parent,
        parent.children.find(
          (node) =>
            isTag(node) && node.name === 'legend' && isHtmlElement(node),
        ),
      );
    }
    return child !== firstLegends.get(parent);
  }

  return (control) => {
    const visited: AnyNode[] = [];
    let isDisabled = false;
    let child = control;
    for (let { parent } = child; parent; { parent } = child) {
      if (isDisablingParent(parent, child)) {
        isDisabled = true;
        break;
      }
      const cached = disabledAncestors.get(parent);
      if (cached !== undefined) {
        isDisabled = cached;
        break;
      }
      visited.push(parent);
      child = parent;
    }
    for (const node of visited) disabledAncestors.set(node, isDisabled);
    return isDisabled;
  };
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
 * When a form is selected, a control inside it that names another form with
 * the `form` attribute is not serialized with it.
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
  const isInDisabledFieldset = createDisabledFieldsetCheck();
  // Resolve all form elements from either forms or collections of form elements
  return this.map((_, elem) => {
    if (isTag(elem) && elem.name === 'form') {
      // XML has no form owners: a form's controls are its descendants.
      if (this.options.xmlMode) {
        return this._make(elem).find(submittableSelector).toArray();
      }
      return isHtmlElement(elem) ? getFormControls(elem) : [];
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
    .filter((_, elem) =>
      this.options.xmlMode ? true : !isInDisabledFieldset(elem),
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
