import { type AnyNode, type Element, isTag } from 'domhandler';

import type { Cheerio } from '../cheerio.js';
import { domEach } from '../utils.js';
import { setOwnValue } from './own-property.js';

/**
 * Get the value of a style property for the first element in the set of matched
 * elements.
 *
 * @category CSS
 * @param names - Optionally the names of the properties of interest.
 * @returns A map of all of the style properties.
 * @see {@link https://api.jquery.com/css/}
 */
export function css<T extends AnyNode>(
  this: Cheerio<T>,
  names?: string[],
): Record<string, string> | undefined;
/**
 * Get the value of a style property for the first element in the set of matched
 * elements.
 *
 * @category CSS
 * @param name - The name of the property.
 * @returns The property value for the given name.
 * @see {@link https://api.jquery.com/css/}
 */
export function css<T extends AnyNode>(
  this: Cheerio<T>,
  name: string,
): string | undefined;
/**
 * Set one CSS property for every matched element.
 *
 * @category CSS
 * @param prop - The name of the property.
 * @param val - The new value.
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/css/}
 */
export function css<T extends AnyNode>(
  this: Cheerio<T>,
  prop: string,
  val: string | ((this: Element, i: number, style: string) => string | void),
): Cheerio<T>;
/**
 * Set multiple CSS properties for every matched element.
 *
 * @category CSS
 * @param map - A map of property names and values.
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/css/}
 */
export function css<T extends AnyNode>(
  this: Cheerio<T>,
  map: Record<string, string>,
): Cheerio<T>;
/**
 * Set multiple CSS properties for every matched element.
 *
 * @category CSS
 * @param prop - The names of the properties.
 * @param val - The new values.
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/css/}
 */
export function css<T extends AnyNode>(
  this: Cheerio<T>,
  prop?: string | string[] | Record<string, string>,
  val?: string | ((this: Element, i: number, style: string) => string | void),
): Cheerio<T> | Record<string, string> | string | undefined {
  if (
    (prop != null && val != null) ||
    // When `prop` is a "plain" object
    (typeof prop === 'object' && !Array.isArray(prop))
  ) {
    return domEach(this, (el, i) => {
      if (isTag(el)) {
        // `prop` can't be an array here anymore.
        setCss(el, prop as string, val, i);
      }
    });
  }

  if (this.length === 0) {
    return;
  }

  return getCss(this[0], prop as string);
}

/**
 * Lowercase A–Z in a property name, as CSS compares names in ASCII case.
 * Custom properties (`--*`) are exact.
 *
 * @param name - The name of the property.
 * @returns The name to compare.
 */
function foldName(name: string): string {
  return name.startsWith('--') || name === name.toLowerCase()
    ? name
    : name.replace(/[A-Z]+/gu, (letters) => letters.toLowerCase());
}

/**
 * Set styles of all elements.
 *
 * @private
 * @param el - Element to set style of.
 * @param prop - Name of property.
 * @param value - Value to set property to.
 * @param idx - Optional index within the selection.
 */
function setCss(
  el: Element,
  prop: string | Record<string, string>,
  value:
    | string
    | ((this: Element, i: number, style: string) => string | void)
    | undefined,
  idx: number,
) {
  if (typeof prop === 'string') {
    const name = foldName(prop);
    let hasOtherSpelling = false;
    const { style } = el.attribs;
    const styles = parse(style, (key) => {
      if (key === prop || foldName(key) !== name) return key;
      hasOtherSpelling = true;
      return prop;
    });

    const val =
      typeof value === 'function' ? value.call(el, idx, styles[prop]) : value;
    if (val == null) return;
    // The function changed the style itself, so apply its value to the new one.
    if (el.attribs['style'] !== style) {
      setCss(el, prop, val, idx);
      return;
    }

    // Replacing another spelling writes last, so nothing in between overrides it.
    if (val === '' || hasOtherSpelling) delete styles[prop];
    if (val !== '') styles[prop] = val;

    el.attribs['style'] = stringify(styles);
  } else if (typeof prop === 'object') {
    const keys = Object.keys(prop);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      setCss(el, k, prop[k], i);
    }
  }
}

/**
 * Get the parsed styles of the first element.
 *
 * @private
 * @category CSS
 * @param el - Element to get styles from.
 * @param props - Optionally the names of the properties of interest.
 * @returns The parsed styles.
 */
function getCss(el: AnyNode, props?: string[]): Record<string, string>;
/**
 * Get a property from the parsed styles of the first element.
 *
 * @private
 * @category CSS
 * @param el - Element to get styles from.
 * @param prop - Name of the prop.
 * @returns The value of the property.
 */
function getCss(el: AnyNode, prop: string): string | undefined;
function getCss(
  el: AnyNode,
  prop?: string | string[],
): Record<string, string> | string | undefined {
  if (!(el && isTag(el))) return;

  const styles = parse(el.attribs['style'], prop ? foldName : undefined);
  if (typeof prop === 'string') {
    return styles[foldName(prop)];
  }
  if (Array.isArray(prop)) {
    const newStyles: Record<string, string> = {};
    for (const item of prop) {
      // Callers without types may pass numbers.
      const value = styles[foldName(String(item))];
      if (value != null) setOwnValue(newStyles, item, value);
    }
    return newStyles;
  }
  return { ...styles };
}

/**
 * Stringify `obj` to styles.
 *
 * @private
 * @category CSS
 * @param obj - Object to stringify.
 * @returns The serialized styles.
 */
function stringify(obj: Record<string, string>): string {
  return Object.keys(obj).reduce(
    (str, prop) => `${str}${str ? ' ' : ''}${prop}: ${obj[prop]};`,
    '',
  );
}

const cssWhitespace = String.raw`(?:\r\n|[\t\n\f\r ])`;
const hexEscape = String.raw`\\[\da-f]{1,6}${cssWhitespace}?`;
/**
 * A letter of `url`, plain or escaped, as itself or by its code point.
 *
 * @param letter - The letter.
 * @param hex - Its code point in hex, matching either case.
 * @returns The pattern.
 */
function urlLetter(letter: string, hex: string): string {
  return String.raw`(?:${letter}|\\(?:0{0,4}${hex}${cssWhitespace}?|${letter}))`;
}
/** The name `url`, any of whose letters may be escaped. */
const urlName =
  urlLetter('u', '[57]5') + urlLetter('r', '[57]2') + urlLetter('l', '[46]c');

/**
 * CSS from one `;`, `(` or `)` to the next, read token by token so that strings,
 * comments and unquoted `url()` arguments hide them. An unescaped newline ends
 * a string. Names are read whole, so `myurl(` is no URL; `#` and `@` start hash
 * and at-keyword tokens, and `<!--` is a CDO token that ends the name before it.
 * A run may end early: without a limit, V8 throws after some million tokens.
 */
// oxlint-disable-next-line require-unicode-regexp -- With `u`, an emoji would end a name, so `😀url(` would read as a URL.
const rCssRun = new RegExp(
  String.raw`[;()[\]{}]?(?:${[
    String.raw`"(?:[^"\\\n\f\r]+|${hexEscape}|\\(?:\r\n|[^]))*"?`,
    String.raw`'(?:[^'\\\n\f\r]+|${hexEscape}|\\(?:\r\n|[^]))*'?`,
    String.raw`/\*[^]*?(?:\*/|$)`,
    '<!--',
    String.raw`${urlName}\((?![\t\n\f\r ]*["'])(?:[^\\)]+|\\[^])*\)?`,
    String.raw`(?:[-\w\0#@\u0080-\uFFFF]|${hexEscape}|\\[^\n\f\r])+`,
    String.raw`[^;()[\]{}]`,
  ].join('|')}){0,1000}`,
  'iy',
);

/** What can hide a semicolon: quotes, escapes, comments, and brackets. */
const rHidesSemicolon = /["'\\[{]|\/\*|\([^();]*[;(]/u;

/** The brackets that can hold semicolons, with the ones that close them. */
const closingBrackets: Record<string, string> = {
  '(': ')',
  '[': ']',
  '{': '}',
};

/** Two hyphens at the start of a name, each of which can be escaped. */
const rCustomProperty =
  /^(?:\\?-|\\(?:00002d|0{0,3}2d(?![\da-f]))(?:\r\n|\s)?){2}/iu;

/**
 * Remove the comments at the start of a trimmed name or value.
 *
 * @private
 * @param str - The name or value.
 * @returns The rest of the string.
 */
function skipComments(str: string): string {
  while (str.startsWith('/*')) {
    const end = str.indexOf('*/', 2);
    if (end === -1) break;
    str = str.slice(end + 2).replace(/^[\t\n\f\r ]+/u, '');
  }
  return str;
}

/**
 * Split a `style` attribute into declarations at the semicolons outside
 * strings, comments and brackets.
 *
 * @param styles - Styles to be split.
 * @returns The individual declarations.
 */
function splitDeclarations(styles: string): string[] {
  if (!(styles.includes(';') && rHidesSemicolon.test(styles))) {
    return styles.split(';');
  }

  const declarations: string[] = [];
  const open: string[] = [];
  let start = 0;

  for (let i = 0; i < styles.length; i = rCssRun.lastIndex) {
    const char = styles[i];
    if (char in closingBrackets) open.push(closingBrackets[char]);
    if (char === open.at(-1)) open.pop();
    if (char === ';' && open.length === 0) {
      declarations.push(styles.slice(start, i));
      start = i + 1;
    }

    rCssRun.lastIndex = i;
    try {
      rCssRun.test(styles);
    } catch {
      // V8 throws for one token of some million characters or escapes.
      return styles.split(';');
    }
  }

  declarations.push(styles.slice(start));

  return declarations;
}

/**
 * Parse `styles`.
 *
 * @private
 * @category CSS
 * @param styles - Styles to be parsed.
 * @param mapName - Maps each property name to its key in the result.
 * @returns The parsed styles.
 */
function parse(
  styles: string,
  mapName?: (name: string) => string,
): Record<string, string> {
  styles = (styles || '').trim();

  if (!styles) return Object.create(null) as Record<string, string>;

  // No prototype, so names like `constructor` or `__proto__` are plain keys.
  const obj = Object.create(null) as Record<string, string>;

  let key: string | undefined;

  for (const str of splitDeclarations(styles)) {
    const n = str.indexOf(':');
    // If there is no :, add to the previous item's value, unless that is blank
    if (n === -1) {
      const trimmed = str.trimEnd();
      if (trimmed.length > 0 && key !== undefined && obj[key] !== '') {
        obj[key] += `;${trimmed}`;
      }
      continue;
    }

    const name = str.slice(0, n).trim();
    const value = str.slice(n + 1).trim();
    // Only a custom property can have a blank value. Browsers ignore the rest.
    if (
      name === '' ||
      (skipComments(value) === '' && !rCustomProperty.test(skipComments(name)))
    ) {
      key = undefined;
      continue;
    }

    key = mapName ? mapName(name) : name;
    obj[key] = value;
  }

  return obj;
}
