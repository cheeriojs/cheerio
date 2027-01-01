/**
 * Methods for getting and modifying attributes.
 *
 * @module cheerio/attributes
 */

import {
  type AnyNode,
  Document,
  Element,
  isDocument,
  isTag,
  Text,
} from 'domhandler';
import { appendChild, innerText, textContent } from 'domutils';

import type { Cheerio } from '../cheerio.js';
import { asciiUppercase, htmlUri, isHtmlElement } from '../constants.js';
import { removeChildren, update as updateDOM } from '../parse.js';
import { text } from '../static.js';
import { domEach } from '../utils.js';
import { setOwnValue } from './own-property.js';

/** Class names are separated by ASCII whitespace only, as in HTML. */
const rspace = /[\t\n\f\r ]+/u;
const dataAttrPrefix = 'data-';
/** In `dataset` keys, a hyphen followed by an ASCII lowercase letter. */
const rdashAlpha = /-([a-z])/gu;

// Attributes that are booleans
const rboolean =
  // oxlint-disable-next-line require-unicode-regexp -- With `u`, `i` would also match ſ as s and the Kelvin sign as k.
  /^(?:autofocus|autoplay|async|checked|controls|defer|disabled|hidden|loop|multiple|open|readonly|required|scoped|selected)$/i;
// Line breaks, which `innerText` turns into `br` elements
const rlineBreak = /\r\n?|\n/u;
// Matches strings that look like JSON objects or arrays
const rbrace = /^\{[\s\S]*\}$|^\[[\s\S]*\]$/u;

// Characters the DOM's `setAttribute` rejects in names: NUL, ASCII whitespace, `/`, `=` or `>`.
const rinvalidAttrName = /[\0\t\n\f\r />=]/u;

/**
 * Checks whether the DOM's `setAttribute` accepts `name`.
 *
 * @private
 * @param name - The attribute's name.
 * @returns Whether `name` is non-empty and holds no rejected character.
 */
function isValidAttrName(name: string): boolean {
  return name.length > 0 && !rinvalidAttrName.test(name);
}

/** Element names for which Cheerio resolves URLs in every parser mode. */
const nonHtmlUrlAttributeElements: Record<'href' | 'src', Set<string>> = {
  href: new Set(['a', 'link']),
  src: new Set(['audio', 'iframe', 'img', 'source', 'video']),
};

/**
 * Elements whose `href` and `src` attributes are reflected as resolved URLs in
 * the DOM.
 *
 * @see https://html.spec.whatwg.org/multipage/urls-and-fetching.html#reflecting-url-attributes
 */
const urlAttributeElements: Record<'href' | 'src', Set<string>> = {
  href: new Set([...nonHtmlUrlAttributeElements.href, 'area', 'base']),
  src: new Set([
    ...nonHtmlUrlAttributeElements.src,
    'embed',
    'input',
    'script',
    'track',
  ]),
};

const rupperCase = /[A-Z]+/gu;
const rnonAscii = /[^\0-\u{7F}]/u;

/**
 * Lowercases A–Z, as HTML parsers store attribute names. `toLowerCase()` alone
 * would also fold letters such as the Kelvin sign.
 *
 * @private
 * @param name - Name of the attribute. JavaScript callers may pass numbers,
 *   which are returned as given.
 * @param xmlMode - Names are exact in XML mode, so they are returned as given.
 * @returns The name with A–Z lowercased.
 */
function lowerName<T>(name: T, xmlMode?: boolean): T | string {
  if (xmlMode || typeof name !== 'string') return name;
  const lower = name.toLowerCase();
  if (lower === name) return name;
  if (!rnonAscii.test(name)) return lower;
  return name.replace(rupperCase, (letters) => letters.toLowerCase());
}

/**
 * Gets the key an attribute is stored under. Names on HTML elements are ASCII
 * case-insensitive: a name not stored as given is stored lowercased, as
 * `setAttribute()` stores it. htmlparser2 doesn't record which elements are
 * HTML, so their names stay exact, as do names in XML mode.
 *
 * @private
 * @param el - Element the attribute belongs to.
 * @param name - Name of the attribute.
 * @param xmlMode - Whether names are exact.
 * @param lower - `lowerName(name)`, for callers that resolve it on many
 *   elements; otherwise it is computed when needed.
 * @returns The key to read, write or remove.
 */
function attrKey(el: Element, name: string, xmlMode?: boolean, lower?: string) {
  if (xmlMode || lower === name || el.namespace !== htmlUri) return name;
  if (!el.attribs || Object.hasOwn(el.attribs, name)) return name;
  lower ??= lowerName(name);
  if (lower !== '__proto__' || Object.hasOwn(el.attribs, lower)) return lower;
  // A clone's record is a plain object, where a string assigned to the
  // inherited `__proto__` is discarded.
  return lower in el.attribs ? name : lower;
}

/**
 * Gets a node's attribute. For boolean attributes, it will return the value's
 * name should it be set.
 *
 * Also supports getting the `value` of several form elements.
 *
 * @category Attributes
 * @param elem - Element to get the attribute of.
 * @param name - Name of the attribute.
 * @param xmlMode - Disable handling of special HTML attributes.
 * @param lower - `lowerName(name)`, if already computed.
 * @returns The attribute's value.
 */
function getAttr(
  elem: AnyNode,
  name: undefined,
  xmlMode?: boolean,
): Record<string, string> | undefined;
function getAttr(
  elem: AnyNode,
  name: string,
  xmlMode?: boolean,
  lower?: string,
): string | undefined;
function getAttr(
  elem: AnyNode,
  name: string | undefined,
  xmlMode?: boolean,
): Record<string, string> | string | undefined;
function getAttr(
  elem: AnyNode,
  name: string | undefined,
  xmlMode?: boolean,
  lower?: string,
): Record<string, string> | string | undefined {
  if (!(elem && isTag(elem))) return;

  elem.attribs ??= {};

  // Return the entire attribs object if no attribute specified
  if (!name) {
    return elem.attribs;
  }

  if (Object.hasOwn(elem.attribs, name)) {
    // Get the (decoded) attribute
    return !xmlMode && rboolean.test(name) ? name : elem.attribs[name];
  }

  // Mimic the DOM and return text content as value for `option's`
  if (elem.name === 'option' && name === 'value') {
    return text(elem.children);
  }

  // Mimic DOM with default value for radios/checkboxes
  if (
    elem.name === 'input' &&
    (elem.attribs['type'] === 'radio' || elem.attribs['type'] === 'checkbox') &&
    name === 'value'
  ) {
    return 'on';
  }

  // On HTML elements, a name not stored as given is read as its lowercase.
  if (xmlMode || elem.namespace !== htmlUri) return;
  if ((lower ??= lowerName(name)) === name) return;
  return getAttr(elem, lower, false, lower);
}

/**
 * Sets the value of an attribute. The attribute will be deleted if the value is
 * `null`. A name the DOM rejects (empty, or holding ASCII whitespace, NUL, `/`,
 * `=` or `>`) is not set; the next major version will throw for it.
 *
 * @private
 * @param el - The element to set the attribute on.
 * @param name - The attribute's name.
 * @param value - The attribute's value.
 * @param isValidName - Whether `name` passed `isValidAttrName()`; callers check
 *   it once per call.
 * @param xmlMode - Whether names are exact; see `attrKey()`.
 * @param lower - `lowerName(name)`, if already computed.
 */
function setAttr(
  el: Element,
  name: string,
  value: string | null | undefined,
  isValidName = true,
  xmlMode?: boolean,
  lower?: string,
) {
  // As in jQuery, `undefined` leaves the attribute unchanged.
  if (value === undefined) return;
  if (value === null) {
    removeAttribute(el, attrKey(el, name, xmlMode, lower));
  } else if (isValidName) {
    el.attribs[attrKey(el, name, xmlMode, lower)] = `${value}`;
  }
}

/**
 * Method for getting attributes. Gets the attribute value for only the first
 * element in the matched set.
 *
 * @category Attributes
 * @example
 *
 * ```js
 * $('ul').attr('id');
 * //=> fruits
 * ```
 *
 * @param name - Name of the attribute.
 * @returns The attribute's value.
 * @see {@link https://api.jquery.com/attr/}
 */
export function attr<T extends AnyNode>(
  this: Cheerio<T>,
  name: string,
): string | undefined;
/**
 * Method for getting all attributes and their values of the first element in
 * the matched set.
 *
 * @category Attributes
 * @example
 *
 * ```js
 * $('ul').attr();
 * //=> { id: 'fruits' }
 * ```
 *
 * @returns The attribute's values.
 * @see {@link https://api.jquery.com/attr/}
 */
export function attr<T extends AnyNode>(
  this: Cheerio<T>,
): Record<string, string> | undefined;
/**
 * Method for setting attributes. Sets the attribute value for all elements in
 * the matched set. If you set an attribute's value to `null`, you remove that
 * attribute. You may also pass a `map` and `function`. If the function returns
 * `undefined`, the attribute is left unchanged.
 *
 * @category Attributes
 * @example
 *
 * ```js
 * $('.apple').attr('id', 'favorite').prop('outerHTML');
 * //=> <li class="apple" id="favorite">Apple</li>
 * ```
 *
 * @param name - Name of the attribute.
 * @param value - The new value of the attribute.
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/attr/}
 */
export function attr<T extends AnyNode>(
  this: Cheerio<T>,
  name: string,
  value?:
    | string
    | null
    | ((this: Element, i: number, attrib: string) => string | null | undefined),
): Cheerio<T>;
/**
 * Method for setting multiple attributes at once. Sets the attribute value for
 * all elements in the matched set. If you set an attribute's value to `null`,
 * you remove that attribute.
 *
 * @category Attributes
 * @example
 *
 * ```js
 * $('.apple').attr({ id: 'favorite' }).prop('outerHTML');
 * //=> <li class="apple" id="favorite">Apple</li>
 * ```
 *
 * @param values - Map of attribute names and values.
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/attr/}
 */
export function attr<T extends AnyNode>(
  this: Cheerio<T>,
  values: Record<string, string | null | undefined>,
): Cheerio<T>;
// oxlint-disable-next-line max-statements, max-lines-per-function -- Each form of the setter has its own loop, which checks a name once for all elements.
export function attr<T extends AnyNode>(
  this: Cheerio<T>,
  name?: string | Record<string, string | null | undefined>,
  value?:
    | string
    | null
    | ((this: Element, i: number, attrib: string) => string | null | undefined),
): string | Cheerio<T> | undefined | Record<string, string> {
  // Set the value (with attr map support)
  if (typeof name === 'object' || value !== undefined) {
    if (typeof value === 'function') {
      if (typeof name !== 'string') {
        throw new TypeError('Bad combination of arguments.');
      }
      const isValidName = isValidAttrName(name);
      const lower = lowerName(name);
      return domEach(this, (el, i) => {
        if (isTag(el)) {
          // The callback may add a spelling or switch the mode: resolve again.
          const key = attrKey(el, name, this.options.xmlMode, lower);
          const old: unknown = el.attribs[key];
          // A clone's record inherits `constructor`, which is no attribute.
          const attrib = typeof old === 'string' ? old : undefined;
          const next = value.call(el, i, attrib!);
          setAttr(el, name, next, isValidName, this.options.xmlMode, lower);
        }
      });
    }
    const len = this.length;
    if (len === 0) return this;
    if (typeof name === 'object') {
      if (len === 1) {
        const el = this[0];
        if (isTag(el)) {
          for (const [objName, objValue] of Object.entries(name)) {
            const { xmlMode } = this.options;
            setAttr(el, objName, objValue, isValidAttrName(objName), xmlMode);
          }
        }
        return this;
      }
      // Names are checked and lowercased once while they keep their position.
      let names: string[] | undefined;
      let isValidNames: boolean[] | undefined;
      let lowers: string[] | undefined;
      for (let i = 0; i < len; i++) {
        const el = this[i];
        if (!isTag(el)) continue;
        const entries = Object.entries(name);
        if (entries.length === 0) continue;
        names ??= [];
        isValidNames ??= [];
        lowers ??= [];
        for (let k = 0; k < entries.length; k++) {
          const [objName, objValue] = entries[k];
          if (names[k] !== objName) {
            names[k] = objName;
            isValidNames[k] = isValidAttrName(objName);
            lowers[k] = lowerName(objName);
          }
          const { xmlMode } = this.options;
          setAttr(el, objName, objValue, isValidNames[k], xmlMode, lowers[k]);
        }
      }
      return this;
    }
    // A removal needs no check: `setAttr()` removes before it reads the result.
    const isValidName =
      typeof name === 'string' && (value == null || isValidAttrName(name));
    const { xmlMode } = this.options;
    const lower = typeof name === 'string' ? lowerName(name, xmlMode) : '';
    for (let i = 0; i < len; i++) {
      const el = this[i];
      if (!isTag(el)) continue;
      if (typeof name !== 'string') {
        throw new TypeError('Bad combination of arguments.');
      }
      setAttr(el, name, value ?? null, isValidName, xmlMode, lower);
    }
    return this;
  }

  return arguments.length > 1
    ? this
    : getAttr(this[0], name, this.options.xmlMode);
}

/**
 * Gets a node's prop.
 *
 * @private
 * @category Attributes
 * @param el - Element to get the prop of.
 * @param name - Name of the prop.
 * @param xmlMode - Disable handling of special HTML attributes.
 * @param lower - `lowerName(name)`, if already computed.
 * @returns The prop's value.
 */
function getProp(
  el: Element,
  name: string,
  xmlMode?: boolean,
  lower?: string,
): string | undefined | boolean | Element[keyof Element] {
  return name in el && name !== 'name' && name !== 'type'
    ? // @ts-expect-error TS doesn't like us accessing the value directly here.
      (el[name] as string | undefined)
    : !xmlMode && rboolean.test(name)
      ? getAttr(el, name, false, lower) !== undefined
      : getAttr(el, name, xmlMode, lower);
}

/**
 * Sets the value of a prop.
 *
 * @private
 * @param el - The element to set the prop on.
 * @param name - The prop's name.
 * @param value - The new value.
 * @param xmlMode - Disable handling of special HTML attributes.
 * @param isValidName - Whether `name` passed `isValidAttrName()`.
 * @param lower - `lowerName(name)`, if already computed.
 */
function setProp(
  el: Element,
  name: string,
  value: unknown,
  xmlMode: boolean | undefined,
  isValidName: boolean,
  lower?: string,
) {
  if (name === 'tagName' || name === 'nodeName') return;
  if (name in el && name !== 'name' && name !== 'type') {
    // @ts-expect-error Overriding value
    el[name] = value;
  } else {
    setAttr(
      el,
      name,
      !xmlMode && rboolean.test(name)
        ? value
          ? ''
          : null
        : `${value as string}`,
      isValidName,
      xmlMode,
      lower,
    );
  }
}

/**
 * Checks whether `prop()` sets a property by replacing an element's children.
 *
 * @private
 * @param name - The property name.
 * @returns Whether `name` is `innerHTML`, `innerText` or `textContent`.
 */
function isContentProp(name: string): boolean {
  return name === 'innerHTML' || name === 'innerText' || name === 'textContent';
}

/**
 * Checks whether an element is an HTML element. Elements from the default
 * parser record whether they are HTML; others follow the selection's mode.
 *
 * @private
 * @param el - The element to check.
 * @param xmlMode - The selection's mode.
 * @returns Whether `el` is an HTML element.
 */
function isHtmlInMode(el: Element, xmlMode: boolean | undefined): boolean {
  return el.namespace === undefined ? !xmlMode : el.namespace === htmlUri;
}

/**
 * Replaces an element's HTML or text content.
 *
 * @private
 * @param instance - The selection the element belongs to.
 * @param el - The element to set the content of.
 * @param name - `innerHTML`, `textContent` or `innerText`.
 * @param value - The new content. `undefined` leaves the children unchanged.
 */
function setContent<T extends AnyNode>(
  instance: Cheerio<T>,
  el: Element,
  name: string,
  value: unknown,
) {
  // Only HTML elements have `innerText`.
  if (
    value === undefined ||
    (name === 'innerText' && !isHtmlInMode(el, instance.options.xmlMode))
  ) {
    return;
  }
  const str = value === null ? '' : `${value as string}`;
  if (name === 'innerHTML') {
    instance._make(el).html(str);
  } else {
    removeChildren(el);
    const runs = name === 'innerText' ? str.split(rlineBreak) : [str];
    for (let i = 0; i < runs.length; i++) {
      if (i > 0) {
        const br = new Element('br', {});
        br.namespace = el.namespace;
        appendChild(el, br);
      }
      if (runs[i]) appendChild(el, new Text(runs[i]));
    }
  }
  // The default parser keeps the contents of a `<template>` in a document.
  if (el.name === 'template' && el.namespace === htmlUri) {
    const contents = new Document([]);
    updateDOM(el.children, contents);
    updateDOM(contents, el);
  }
}

interface StyleProp {
  length: number;
  [key: string]: string | number;
  [index: number]: string;
}
/**
 * Get a string representation of the element.
 *
 * @param name - Name of the property.
 * @returns The first node's text or HTML, `null` if it has no HTML, or
 *   `undefined` for an empty selection.
 */
export function prop<T extends AnyNode>(
  this: Cheerio<T>,
  name: 'innerHTML' | 'outerHTML' | 'innerText' | 'textContent',
): string | null;
/**
 * Set the content of each element. For `innerHTML`, `null` passes an empty
 * string to `html()` with the active parser. For `textContent` and writable
 * `innerText`, `null` and `''` clear the content. A function returning
 * `undefined` leaves the children unchanged. `innerText` turns line breaks into
 * `br` elements. Cheerio skips SVG and MathML elements identified by the
 * parser. For elements without that information, including markup parsed by
 * `cheerio/slim`, it writes in HTML mode and skips the write in XML mode.
 * Reading it back omits the inserted line breaks. In a map, as for every other
 * property, a function is a value, not a callback. Setting `outerHTML` writes
 * an attribute; use `replaceWith()` to replace an element.
 *
 * @param name - Name of the property.
 * @param value - The new content, or a function returning it, called with the
 *   element's index and the property's current value.
 * @returns The instance itself.
 */
export function prop<T extends AnyNode>(
  this: Cheerio<T>,
  name: 'innerHTML' | 'innerText' | 'textContent',
  value:
    | string
    | number
    | null
    | ((
        this: Element,
        i: number,
        oldValue: string,
      ) => string | number | null | undefined),
): Cheerio<T>;
/**
 * Get a parsed CSS style object.
 *
 * @param name - Name of the property.
 * @returns The style object, or `undefined` if the element has no `style`
 *   attribute.
 */
export function prop<T extends AnyNode>(
  this: Cheerio<T>,
  name: 'style',
): StyleProp | undefined;

/**
 * Method for getting and setting properties. Gets the property value for only
 * the first element in the matched set.
 *
 * @category Attributes
 * @example
 *
 * ```js
 * const checkbox = $('<input type="checkbox">');
 * checkbox.prop('checked');
 * //=> false
 *
 * checkbox.prop('checked', true).val();
 * //=> on
 * ```
 *
 * @param name - Name of the property.
 * @returns If `value` is specified the instance itself, otherwise the prop's
 *   value.
 * @see {@link https://api.jquery.com/prop/}
 */
export function prop<T extends AnyNode>(
  this: Cheerio<T>,
  name: 'tagName' | 'nodeName' | 'name' | 'type',
): string | undefined;
/**
 * Resolve `href` or `src` of supported elements. Requires the `baseURI` option
 * to be set, and a global `URL` object to be part of the environment.
 *
 * `href` is resolved for `a`, `area`, `base` and `link` elements, `src` for
 * `audio`, `embed`, `iframe`, `img`, `input`, `script`, `source`, `track` and
 * `video` elements. In XML mode and on SVG and MathML elements as parse5 (the
 * default) builds them, only `a`, `link`, `audio`, `iframe`, `img`, `source` and
 * `video` resolve. In HTML mode, every element htmlparser2 builds counts as
 * HTML.
 *
 * @example With `baseURI` set to `'https://example.com'`:
 *
 * ```js
 * $('<img src="image.png">').prop('src');
 * //=> 'https://example.com/image.png'
 * ```
 *
 * @param name - Name of the property.
 * @returns The resolved URL, or `undefined` if the element is not supported.
 */
export function prop<T extends AnyNode>(
  this: Cheerio<T>,
  // oxlint-disable-next-line typescript/unified-signatures -- TypeDoc documents URL resolution in a separate overload.
  name: 'href' | 'src',
): string | undefined;
/**
 * Get a property of an element.
 *
 * @param name - Name of the property.
 * @returns The property's value.
 */
export function prop<T extends AnyNode, K extends keyof Element>(
  this: Cheerio<T>,
  name: K,
): Element[K];
/**
 * Set a property of an element.
 *
 * @param name - Name of the property.
 * @param value - Value to set the property to.
 * @returns The instance itself.
 */
export function prop<T extends AnyNode, K extends keyof Element>(
  this: Cheerio<T>,
  name: K,
  value:
    | Element[K]
    | ((
        this: Element,
        i: number,
        /*
         * `name` and `type` are read from the attributes, not the element.
         * A missing optional property also falls back to the attribute.
         */
        prop: K extends 'name' | 'type'
          ? string | undefined
          : Element extends Record<K, unknown>
            ? Element[K]
            : Element[K] | string,
      ) => Element[keyof Element]),
): Cheerio<T>;
/**
 * Set multiple properties of an element.
 *
 * @example
 *
 * ```js
 * $('input[type="checkbox"]').prop({
 *   checked: true,
 *   disabled: false,
 * });
 * ```
 *
 * @param map - Object of properties to set.
 * @returns The instance itself.
 */
export function prop<T extends AnyNode>(
  this: Cheerio<T>,
  map: Record<string, string | Element[keyof Element] | boolean>,
): Cheerio<T>;
/**
 * Set a property of an element.
 *
 * @param name - Name of the property.
 * @param value - Value to set the property to.
 * @returns The instance itself.
 */
export function prop<T extends AnyNode>(
  this: Cheerio<T>,
  name: string,
  value:
    | string
    | boolean
    | null
    | ((this: Element, i: number, prop: string) => string | boolean),
): Cheerio<T>;
/**
 * Get a property of an element.
 *
 * @param name - The property's name.
 * @returns The property's value.
 */
export function prop<T extends AnyNode>(this: Cheerio<T>, name: string): string;
// oxlint-disable-next-line max-statements, max-lines-per-function -- One case per computed property, then a loop for each form of the setter, which checks a name once for all elements.
export function prop<T extends AnyNode>(
  this: Cheerio<T>,
  name: string | Record<string, string | Element[keyof Element] | boolean>,
  value?: unknown,
):
  | Cheerio<T>
  | string
  | boolean
  | undefined
  | null
  | Element[keyof Element]
  | StyleProp {
  if (typeof name === 'string' && value === undefined) {
    const el = this[0];

    if (!el) return;

    switch (name) {
      case 'style': {
        if (!isTag(el)) return;
        const property = this.css() as StyleProp;
        const keys = Object.keys(property);
        for (let i = 0; i < keys.length; i++) {
          property[i] = keys[i];
        }

        property.length = keys.length;

        return property;
      }
      case 'tagName':
      case 'nodeName': {
        if (!isTag(el)) return;
        // Only HTML elements in an HTML document have upper-cased names.
        return isHtmlInMode(el, this.options.xmlMode)
          ? el.name.toUpperCase()
          : el.name;
      }

      case 'href':
      case 'src': {
        if (!isTag(el)) return;
        const prop = el.attribs?.[name];

        // A URI cleared to `null` through `prop()` does not count as HTML.
        const urlElements =
          !this.options.xmlMode && el.namespace !== null && isHtmlElement(el)
            ? urlAttributeElements
            : nonHtmlUrlAttributeElements;

        if (
          urlElements[name].has(el.tagName) &&
          prop !== undefined &&
          this.options.baseURI
        ) {
          try {
            return new URL(prop, this.options.baseURI).href;
          } catch (error) {
            // Elements resolved in every mode throw; the others keep the value.
            if (nonHtmlUrlAttributeElements[name].has(el.tagName)) throw error;
            return prop;
          }
        }

        return prop;
      }

      case 'innerText': {
        return innerText(el);
      }

      case 'textContent': {
        return textContent(el);
      }

      case 'outerHTML': {
        if (isDocument(el)) return this.html();
        return this.clone().wrap('<container />').parent().html();
      }

      case 'innerHTML': {
        return this.html();
      }

      default: {
        if (!isTag(el)) return;
        return getProp(el, name, this.options.xmlMode);
      }
    }
  }

  if (typeof name === 'object' || value !== undefined) {
    if (typeof name === 'string' && isContentProp(name)) {
      return domEach(this, (el, i) => {
        if (!isTag(el)) return;
        const content: unknown =
          typeof value === 'function'
            ? value.call(el, i, this._make(el).prop(name))
            : value;
        setContent(this, el, name, content);
      });
    }
    if (typeof value === 'function') {
      if (typeof name === 'object') {
        throw new TypeError('Bad combination of arguments.');
      }
      const isValidName = typeof name !== 'string' || isValidAttrName(name);
      const lower = lowerName(name);
      return domEach(this, (el, i) => {
        if (isTag(el)) {
          setProp(
            el,
            name,
            value.call(el, i, getProp(el, name, this.options.xmlMode, lower)),
            this.options.xmlMode,
            isValidName,
            lower,
          );
        }
      });
    }

    const len = this.length;
    if (len === 0) return this;
    if (typeof name === 'object') {
      if (len === 1) {
        const el = this[0];
        if (!isTag(el)) return this;
        for (const [key, val] of Object.entries(name)) {
          if (isContentProp(key)) setContent(this, el, key, val);
          else {
            setProp(el, key, val, this.options.xmlMode, isValidAttrName(key));
          }
        }
        return this;
      }
      // Names are checked and lowercased once while they keep their position.
      let names: string[] | undefined;
      let isValidNames: boolean[] | undefined;
      let lowers: string[] | undefined;
      for (let i = 0; i < len; i++) {
        const el = this[i];
        if (!isTag(el)) continue;
        const entries = Object.entries(name);
        if (entries.length === 0) continue;
        names ??= [];
        isValidNames ??= [];
        lowers ??= [];
        for (let k = 0; k < entries.length; k++) {
          const [key, val] = entries[k];
          if (names[k] !== key) {
            names[k] = key;
            isValidNames[k] = isValidAttrName(key);
            lowers[k] = lowerName(key);
          }
          const { xmlMode } = this.options;
          if (isContentProp(key)) setContent(this, el, key, val);
          else setProp(el, key, val, xmlMode, isValidNames[k], lowers[k]);
        }
      }
      return this;
    }

    const isValidName = typeof name !== 'string' || isValidAttrName(name);
    const lower = lowerName(name, this.options.xmlMode);
    for (let i = 0; i < len; i++) {
      const el = this[i];
      if (isTag(el)) {
        setProp(el, name, value, this.options.xmlMode, isValidName, lower);
      }
    }
    return this;
  }

  return;
}

/**
 * An element with a data attribute.
 *
 * @private
 */
interface DataElement extends Element {
  /** The data attribute. */
  data?: Record<string, unknown>;
}

/**
 * Sets the value of a data attribute.
 *
 * @private
 * @param elem - The element to set the data attribute on.
 * @param name - The data attribute's name.
 * @param value - The data attribute's value.
 */
function setData(
  elem: DataElement,
  name: string | Record<string, unknown>,
  value?: unknown,
) {
  elem.data ??= {};

  if (typeof name === 'object') {
    if (Object.hasOwn(name, '__proto__')) {
      // `Object.assign()` would replace the prototype.
      for (const key of Reflect.ownKeys(name) as string[]) {
        if (Object.prototype.propertyIsEnumerable.call(name, key)) {
          setOwnValue(elem.data, key, name[key]);
        }
      }
    } else {
      Object.assign(elem.data, name);
    }
  } else if (typeof name === 'string' && value !== undefined) {
    setOwnValue(elem.data, name, value);
  }
}

/**
 * Read _all_ HTML5 `data-*` attributes from the equivalent HTML5 `data-*`
 * attribute, and cache the value in the node's internal data store.
 *
 * @private
 * @category Attributes
 * @param el - Element to get the data attribute of.
 * @returns A map with all of the data attributes.
 */
function readAllData(el: DataElement): unknown {
  const data = (el.data ??= {});

  for (const [domName, domValue] of Object.entries(el.attribs)) {
    if (!domName.startsWith(dataAttrPrefix)) {
      continue;
    }

    const jsName = domName
      .slice(dataAttrPrefix.length)
      .replace(rdashAlpha, (_, letter: string) => letter.toUpperCase());

    if (!Object.hasOwn(data, jsName)) {
      // `data-__proto__` gives the key `__proto__`, which a browser's `dataset`
      // also has as an own enumerable property.
      setOwnValue(data, jsName, parseDataValue(domValue));
    }
  }

  return data;
}

/**
 * Read the specified attribute from the equivalent HTML5 `data-*` attribute,
 * and (if present) cache the value in the node's internal data store.
 *
 * @category Attributes
 * @param el - Element to get the data attribute of.
 * @param name - Name of the data attribute.
 * @returns The data attribute's value.
 */
function readData(el: DataElement, name: string): unknown {
  // The reverse of `readAllData()`: only ASCII capitals stand for a hyphen.
  const domName =
    dataAttrPrefix +
    name.replace(asciiUppercase, (letter) => `-${letter.toLowerCase()}`);
  const data = (el.data ??= {});

  if (Object.hasOwn(data, name)) {
    return data[name];
  }

  if (Object.hasOwn(el.attribs, domName)) {
    const value = parseDataValue(el.attribs[domName]);
    setOwnValue(data, name, value);
    return value;
  }

  return;
}

/**
 * Coerce string data-* attributes to their corresponding JavaScript primitives.
 *
 * @category Attributes
 * @param value - The value to parse.
 * @returns The parsed value.
 */
function parseDataValue(value: string): unknown {
  if (value === 'null') return null;
  if (value === 'true') return true;
  if (value === 'false') return false;
  const num = Number(value);
  if (value === String(num)) return num;
  if (rbrace.test(value)) {
    try {
      return JSON.parse(value);
    } catch {
      /* Ignore */
    }
  }
  return value;
}

/**
 * Method for getting data attributes, for only the first element in the matched
 * set.
 *
 * @category Attributes
 * @example
 *
 * ```js
 * $('<div data-apple-color="red"></div>').data('apple-color');
 * //=> 'red'
 * ```
 *
 * @param name - Name of the data attribute.
 * @returns The data attribute's value, or `undefined` if the attribute does not
 *   exist.
 * @see {@link https://api.jquery.com/data/}
 */
export function data<T extends AnyNode>(
  this: Cheerio<T>,
  name: string,
): unknown;
/**
 * Method for getting all of an element's data attributes, for only the first
 * element in the matched set.
 *
 * @category Attributes
 * @example
 *
 * ```js
 * $('<div data-apple-color="red"></div>').data();
 * //=> { appleColor: 'red' }
 * ```
 *
 * @returns A map with all of the data attributes.
 * @see {@link https://api.jquery.com/data/}
 */
export function data<T extends AnyNode>(
  this: Cheerio<T>,
): Record<string, unknown>;
/**
 * Method for setting data attributes on every element in the matched set.
 *
 * @category Attributes
 * @example
 *
 * ```js
 * const apple = $('.apple').data('kind', 'mac');
 *
 * apple.data('kind');
 * //=> 'mac'
 * ```
 *
 * @param name - Name of the data attribute.
 * @param value - The new value.
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/data/}
 */
export function data<T extends AnyNode>(
  this: Cheerio<T>,
  name: string,
  value: unknown,
): Cheerio<T>;
/**
 * Method for setting multiple data attributes at once on every element in the
 * matched set.
 *
 * @category Attributes
 * @example
 *
 * ```js
 * const apple = $('.apple').data({ kind: 'mac' });
 *
 * apple.data('kind');
 * //=> 'mac'
 * ```
 *
 * @param values - Map of names to values.
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/data/}
 */
export function data<T extends AnyNode>(
  this: Cheerio<T>,
  values: Record<string, unknown>,
): Cheerio<T>;
export function data<T extends AnyNode>(
  this: Cheerio<T>,
  name?: string | Record<string, unknown>,
  value?: unknown,
): unknown {
  // Set the value (with attr map support)
  if (name != null && (typeof name === 'object' || value !== undefined)) {
    return domEach(this, (el) => {
      if (isTag(el)) {
        setData(el, name, value);
      }
    });
  }

  const elem = this[0];

  if (!(elem && isTag(elem))) return;

  const dataEl: DataElement = elem;
  dataEl.data ??= {};

  // Return the entire data object if no data specified
  if (name == null) {
    return readAllData(dataEl);
  }

  return readData(dataEl, name);
}

/**
 * Checks whether `val()` can write to every node with a single setter call.
 * Textareas share the text setter; inputs, buttons and options share the
 * attribute setter.
 *
 * @param nodes - Nodes to check; the list may have holes.
 * @returns Whether all nodes are controls with the same setter.
 */
function shareValueSetter(nodes: ArrayLike<AnyNode | undefined>): boolean {
  const first = nodes[0];
  const textareas = first && isTag(first) && first.name === 'textarea';

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (
      !node ||
      !isTag(node) ||
      (textareas
        ? node.name !== 'textarea'
        : node.name !== 'input' &&
          node.name !== 'button' &&
          node.name !== 'option')
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Method for getting the value of the first element in the matched set (input,
 * select, or textarea). Note: Support for `map`, and `function` has not been
 * added yet.
 *
 * @category Attributes
 * @example
 *
 * ```js
 * $('<input type="text" value="input_text">').val();
 * //=> input_text
 * ```
 *
 * @returns The value.
 * @see {@link https://api.jquery.com/val/}
 */
export function val<T extends AnyNode>(
  this: Cheerio<T>,
): string | undefined | string[];
/**
 * Method for setting the value of input, select, and textarea. Note: Support
 * for `map`, and `function` has not been added yet.
 *
 * @category Attributes
 * @example
 *
 * ```js
 * $('<input type="text">').val('test').prop('outerHTML');
 * //=> <input type="text" value="test">
 * ```
 *
 * @param value - The new value.
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/val/}
 */
export function val<T extends AnyNode>(
  this: Cheerio<T>,
  value: string | string[],
): Cheerio<T>;
// oxlint-disable-next-line max-statements -- Each case holds the getter and the setter of one kind of control.
export function val<T extends AnyNode>(
  this: Cheerio<T>,
  value?: string | string[],
): string | string[] | Cheerio<T> | undefined {
  const querying = arguments.length === 0;
  /*
   * Strings and arrays get each control's own setter; other values, such as
   * functions, go to the first node's setter as a whole.
   */
  if (
    (typeof value === 'string' || Array.isArray(value)) &&
    this.length > 1 &&
    !shareValueSetter(this)
  ) {
    return domEach(this, (element) => {
      if (element && isTag(element)) this._make(element).val(value);
    });
  }
  const element = this[0];

  if (!(element && isTag(element))) return querying ? undefined : this;

  switch (element.name) {
    case 'textarea': {
      if (querying) return text(element.children);
      return this.text(value as string);
    }
    case 'select': {
      if (!querying) {
        if (this.attr('multiple') == null && typeof value === 'object') {
          return this;
        }

        const options = this.find('option');
        options.removeAttr('selected');

        // Coerce to strings, so numbers passed from JavaScript still match.
        const values =
          typeof value === 'object' ? value.map(String) : [String(value)];
        for (const el of options) {
          /*
           * Resolve an option's value the same way the getter does: the
           * `value` attribute, falling back to its text content. Compare
           * directly instead of building a selector, so values containing
           * characters such as `"` or `\` are matched literally.
           */
          const optionValue = el.attribs['value'] ?? text(el.children);
          if (values.includes(optionValue)) {
            el.attribs['selected'] = '';
          }
        }

        return this;
      }

      const option = this._make(element).find('option:selected');

      return this.attr('multiple')
        ? option
            .toArray()
            .map((el) => getAttr(el, 'value', this.options.xmlMode) ?? '')
        : option.attr('value');
    }
    case 'button':
    case 'input':
    case 'option': {
      if (querying) return this.attr('value');

      if (Array.isArray(value)) {
        /*
         * An array checks the checkbox and radio inputs whose value is in
         * the array and unchecks the rest, matching jQuery. Other elements
         * keep the previous behaviour of receiving the array as their value.
         */
        const values = new Set(value.map(String));
        return domEach(this, (el) => {
          if (!isTag(el)) return;
          /*
           * Match the type exactly, as the value getter does, so an input
           * checked by its default value `on` also reads that value.
           */
          const { type } = el.attribs;
          if (
            el.name === 'input' &&
            (type === 'checkbox' || type === 'radio')
          ) {
            if (values.has(el.attribs['value'] ?? 'on')) {
              el.attribs['checked'] = '';
            } else {
              delete el.attribs['checked'];
            }
          } else {
            setAttr(el, 'value', String(value));
          }
        });
      }

      return this.attr('value', value);
    }
  }

  return;
}

/**
 * Remove an attribute.
 *
 * @param elem - Node to remove attribute from.
 * @param name - Name of the attribute to remove.
 */
function removeAttribute(elem: Element, name: string) {
  if (!(elem.attribs && Object.hasOwn(elem.attribs, name))) return;

  delete elem.attribs[name];
}

/**
 * Removes ASCII whitespace from both ends. Unlike `trim()`, this keeps a
 * non-breaking space, which can be part of a class name.
 *
 * @param str - String to trim.
 * @returns The trimmed string.
 */
function trimAscii(str: string): string {
  // Most names need no trimming.
  if (str.charCodeAt(0) > 32 && str.charCodeAt(str.length - 1) > 32) return str;

  let start = 0;
  let end = str.length;
  while (start < end && rspace.test(str[start])) start++;
  while (start < end && rspace.test(str[end - 1])) end--;
  return str.slice(start, end);
}

/**
 * Splits a space-separated list of names to individual names.
 *
 * @category Attributes
 * @param names - Names to split.
 * @returns - Split names.
 */
function splitNames(names?: string): string[] {
  return names ? trimAscii(names).split(rspace) : [];
}

/**
 * Splits class names given as a string or an array. Array entries that hold no
 * name are skipped.
 *
 * @category Attributes
 * @param names - Class names to split.
 * @returns - Split names.
 */
function splitClassNames(names?: string | string[]): string[] {
  if (Array.isArray(names)) return names.flatMap(splitNames).filter(Boolean);
  return splitNames(names);
}

/**
 * Method for removing attributes by `name`.
 *
 * @category Attributes
 * @example
 *
 * ```js
 * $('.pear').removeAttr('class').prop('outerHTML');
 * //=> <li>Pear</li>
 *
 * $('.apple').attr('id', 'favorite');
 * $('.apple').removeAttr('id class').prop('outerHTML');
 * //=> <li>Apple</li>
 * ```
 *
 * @param name - Name of the attribute.
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/removeAttr/}
 */
export function removeAttr<T extends AnyNode>(
  this: Cheerio<T>,
  name: string,
): Cheerio<T> {
  const attrNames = splitNames(name);
  const { xmlMode } = this.options;

  for (const attrName of attrNames) {
    const lower = lowerName(attrName, xmlMode);
    domEach(this, (el) => {
      if (isTag(el)) removeAttribute(el, attrKey(el, attrName, xmlMode, lower));
    });
  }

  return this;
}

/**
 * Check to see if _any_ of the matched elements have the given `className`.
 *
 * @category Attributes
 * @example
 *
 * ```js
 * $('.pear').hasClass('pear');
 * //=> true
 *
 * $('apple').hasClass('fruit');
 * //=> false
 *
 * $('li').hasClass('pear');
 * //=> true
 * ```
 *
 * @param className - Name of the class.
 * @returns Indicates if an element has the given `className`.
 * @see {@link https://api.jquery.com/hasClass/}
 */
export function hasClass<T extends AnyNode>(
  this: Cheerio<T>,
  className: string,
): boolean {
  return Array.prototype.some.call(this, (elem: T) => {
    const clazz = isTag(elem) && elem.attribs['class'];
    return !!clazz && className.length > 0 && containsClass(clazz, className);
  });
}

/**
 * Checks if a class list contains a class.
 *
 * @param classList - The value of a `class` attribute.
 * @param className - Name of the class. Must not be empty.
 * @returns Whether the name is in the list, between ASCII whitespace.
 */
function containsClass(classList: string, className: string): boolean {
  for (
    let idx = classList.indexOf(className);
    idx > -1;
    idx = classList.indexOf(className, idx + 1)
  ) {
    const end = idx + className.length;

    if (
      (idx === 0 || rspace.test(classList[idx - 1])) &&
      (end === classList.length || rspace.test(classList[end]))
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Adds class(es) to all of the matched elements. Also accepts a `function`.
 *
 * @category Attributes
 * @example
 *
 * ```js
 * $('.pear').addClass('fruit').prop('outerHTML');
 * //=> <li class="pear fruit">Pear</li>
 *
 * $('.apple').addClass('fruit red').prop('outerHTML');
 * //=> <li class="apple fruit red">Apple</li>
 * ```
 *
 * @param value - Name of new class, an array of class names, or a function returning either.
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/addClass/}
 */
export function addClass<T extends AnyNode, R extends ArrayLike<T>>(
  this: R,
  value?:
    | string
    | string[]
    | ((
        this: Element,
        i: number,
        className: string,
      ) => string | string[] | undefined),
): R {
  // Support functions
  if (typeof value === 'function') {
    return domEach(this, (el, i) => {
      if (!isTag(el)) {
        return;
      }

      const className = el.attribs['class'] || '';
      addClass.call([el], value.call(el, i, className));
    });
  }

  // Return if no value or not a string, array or function
  if (!value || (typeof value !== 'string' && !Array.isArray(value))) {
    return this;
  }

  const classNames = Array.isArray(value)
    ? splitClassNames(value)
    : value.split(rspace);
  if (classNames.length === 0) return this;
  const numElements = this.length;

  for (let i = 0; i < numElements; i++) {
    const el = this[i];
    // If selected element isn't a tag, move on
    if (!isTag(el)) continue;

    // If we don't already have classes — always set xmlMode to false here, as it doesn't matter for classes
    const className = getAttr(el, 'class', false, 'class');

    if (className) {
      let classes = trimAscii(className);

      for (const cn of classNames) {
        if (cn && !containsClass(classes, cn)) {
          classes += classes ? ` ${cn}` : cn;
        }
      }

      el.attribs['class'] = classes;
    } else {
      el.attribs['class'] = trimAscii(classNames.join(' '));
    }
  }

  return this;
}

/**
 * Removes one or more space-separated classes from the selected elements. If no
 * `className` is defined, all classes will be removed. Also accepts a
 * `function`.
 *
 * @category Attributes
 * @example
 *
 * ```js
 * $('.pear').removeClass('pear').prop('outerHTML');
 * //=> <li class="">Pear</li>
 *
 * $('.apple').addClass('red').removeClass().prop('outerHTML');
 * //=> <li class="">Apple</li>
 * ```
 *
 * @param name - Name of the class, an array of class names, or a function returning either. If not specified, removes all classes.
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/removeClass/}
 */
export function removeClass<T extends AnyNode, R extends ArrayLike<T>>(
  this: R,
  name?:
    | string
    | string[]
    | ((
        this: Element,
        i: number,
        className: string,
      ) => string | string[] | undefined),
): R {
  // Handle if value is a function
  if (typeof name === 'function') {
    return domEach(this, (el, i) => {
      if (isTag(el)) {
        removeClass.call([el], name.call(el, i, el.attribs['class'] || ''));
      }
    });
  }

  const classes = splitClassNames(name);
  const removeAll = arguments.length === 0;
  if (!removeAll && classes.length === 0) return this;

  return domEach(this, (el) => {
    if (!isTag(el)) return;

    if (removeAll) {
      // Short circuit the remove all case as this is the nice one
      el.attribs['class'] = '';
    } else {
      const elClasses = splitNames(el.attribs['class']);
      let kept = 0;
      for (const className of elClasses) {
        if (!classes.includes(className)) elClasses[kept++] = className;
      }
      if (kept !== elClasses.length) {
        elClasses.length = kept;
        el.attribs['class'] = elClasses.join(' ');
      }
    }
  });
}

/**
 * Add or remove class(es) from the matched elements, depending on either the
 * class's presence or the value of the switch argument. Also accepts a
 * `function`.
 *
 * @category Attributes
 * @example
 *
 * ```js
 * $('.apple').toggleClass('apple fruit').prop('outerHTML');
 * //=> <li class="fruit">Apple</li>
 *
 * $('.orange').toggleClass('orange fruit', true).prop('outerHTML');
 * //=> <li class="orange fruit">Orange</li>
 * ```
 *
 * @param value - Name of the class, an array of class names, or a function returning either.
 * @param stateVal - If specified the state of the class.
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/toggleClass/}
 */
export function toggleClass<T extends AnyNode, R extends ArrayLike<T>>(
  this: R,
  value?:
    | string
    | string[]
    | ((
        this: Element,
        i: number,
        className: string,
        stateVal?: boolean,
      ) => string | string[] | undefined),
  stateVal?: boolean,
): R {
  // Support functions
  if (typeof value === 'function') {
    return domEach(this, (el, i) => {
      if (isTag(el)) {
        toggleClass.call(
          [el],
          value.call(el, i, el.attribs['class'] || '', stateVal),
          stateVal,
        );
      }
    });
  }

  // Return if no value or not a string, array or function
  if (!value || (typeof value !== 'string' && !Array.isArray(value))) {
    return this;
  }

  const classNames = Array.isArray(value)
    ? splitClassNames(value)
    : value.split(rspace);
  if (classNames.length === 0) return this;
  const numClasses = classNames.length;
  const state = typeof stateVal === 'boolean' ? (stateVal ? 1 : -1) : 0;
  const numElements = this.length;

  for (let i = 0; i < numElements; i++) {
    const el = this[i];
    // If selected element isn't a tag, move on
    if (!isTag(el)) continue;

    const elementClasses = splitNames(el.attribs['class']);

    // Check if class already exists
    for (let j = 0; j < numClasses; j++) {
      // Check if the class name is currently defined
      const index = elementClasses.indexOf(classNames[j]);

      // Add if stateValue === true or we are toggling and there is no value
      if (state >= 0 && index === -1) {
        elementClasses.push(classNames[j]);
      } else if (state <= 0 && index !== -1) {
        // Otherwise remove every copy, keeping the other classes in order
        let kept = index;
        for (let k = index + 1; k < elementClasses.length; k++) {
          if (elementClasses[k] !== classNames[j]) {
            elementClasses[kept++] = elementClasses[k];
          }
        }
        elementClasses.length = kept;
      }
    }

    el.attribs['class'] = elementClasses.join(' ');
  }

  return this;
}
