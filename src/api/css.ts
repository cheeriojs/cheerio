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
 * @param name - The name of the property, hyphenated or in camelCase.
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
 * @param prop - The name of the property, hyphenated or in camelCase.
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
 * A camelCase name, which may start with a vendor prefix (`WebkitTransform`).
 * `coLOR`, with two capitals in a row, is only `color` in another case. So is
 * `cOlor`: no property but `z-index` starts with a word of one letter.
 */
const rCamelCase =
  /^(?:[a-z]{2,}|z(?=I)|Webkit|Moz|Ms)(?:[A-Z][a-z]+)*[A-Z][a-z]*$/;
/** Where the hyphens go. `msTransform` gets one in front, `msoAscii` does not. */
const rCamelWord = /^(?=(?:webkit|moz|ms)[A-Z])|[A-Z]/g;

/**
 * Hyphenate a camelCase name and lowercase A–Z, as CSS compares names in ASCII
 * case. Custom properties (`--*`) are exact.
 *
 * @param name - The name of the property.
 * @param wanted - The names to find, for a name in a style: `backGround` there is
 *   `background` if that is one of them.
 * @returns The name to compare.
 */
function foldName(name: string, wanted?: string[]): string {
  if (name.startsWith('--') || name === name.toLowerCase()) return name;
  if (name === 'cssFloat') return 'float';
  return rCamelCase.test(name) && !wanted?.includes(name.toLowerCase())
    ? name.replace(rCamelWord, (letter) => `-${letter.toLowerCase()}`)
    : name.replace(/[A-Z]+/g, (letters) => letters.toLowerCase());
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
    // With the same length, only the case differs: write the name as passed.
    const spelling = name.length === prop.length ? prop : name;
    let hasOtherSpelling = false;
    const { style } = el.attribs;
    const styles = parse(style, (key) => {
      if (key === spelling || foldName(key, [name]) !== name) return key;
      hasOtherSpelling = true;
      return spelling;
    });

    const val =
      typeof value === 'function'
        ? value.call(el, idx, styles[spelling])
        : value;
    if (val == null) return;
    // The function changed the style itself, so apply its value to the new one.
    if (el.attribs['style'] !== style) {
      setCss(el, prop, val, idx);
      return;
    }

    // Replacing another spelling writes last, so nothing in between overrides it.
    if (val === '' || hasOtherSpelling) delete styles[spelling];
    if (val !== '') styles[spelling] = val;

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

  const { style } = el.attribs;
  if (typeof prop === 'string') {
    const names = [foldName(prop)];
    return parse(style, (key) => foldName(key, names))[names[0]];
  }
  if (Array.isArray(prop)) {
    // Callers without types may pass numbers.
    const names = prop.map((item) => foldName(String(item)));
    const styles = parse(style, (key) => foldName(key, names));
    const newStyles: Record<string, string> = {};
    for (let i = 0; i < names.length; i++) {
      const value = styles[names[i]];
      if (value != null) setOwnValue(newStyles, prop[i], value);
    }
    return newStyles;
  }
  return { ...parse(style) };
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
const rCssRun = new RegExp(
  `[;()]?(?:${[
    String.raw`"(?:[^"\\\n\f\r]+|${hexEscape}|\\(?:\r\n|[^]))*"?`,
    String.raw`'(?:[^'\\\n\f\r]+|${hexEscape}|\\(?:\r\n|[^]))*'?`,
    String.raw`/\*[^]*?(?:\*/|$)`,
    '<!--',
    String.raw`${urlName}\((?![\t\n\f\r ]*["'])(?:[^\\)]+|\\[^])*\)?`,
    String.raw`(?:[-\w\0#@\u0080-\uFFFF]|${hexEscape}|\\[^\n\f\r])+`,
    '[^;()]',
  ].join('|')}){0,1000}`,
  'iy',
);

/** What can hide a semicolon: quotes, escapes, comments, and parentheses. */
const rHidesSemicolon = /["'\\]|\/\*|\([^();]*[;(]/;

/**
 * Split a `style` attribute into declarations at the semicolons outside
 * strings, comments and parentheses.
 *
 * @param styles - Styles to be split.
 * @returns The individual declarations.
 */
function splitDeclarations(styles: string): string[] {
  if (!(styles.includes(';') && rHidesSemicolon.test(styles))) {
    return styles.split(';');
  }

  const declarations: string[] = [];
  let depth = 0;
  let start = 0;

  for (let i = 0; i < styles.length; i = rCssRun.lastIndex) {
    if (styles[i] === '(') depth++;
    if (styles[i] === ')' && depth > 0) depth--;
    if (styles[i] === ';' && depth === 0) {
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
    // If there is no :, or if it is the first/last character, add to the previous item's value
    if (n < 1 || n === str.length - 1) {
      const trimmed = str.trimEnd();
      if (trimmed.length > 0 && key !== undefined) {
        obj[key] += `;${trimmed}`;
      }
    } else {
      key = str.slice(0, n).trim();
      if (mapName) key = mapName(key);
      obj[key] = str.slice(n + 1).trim();
    }
  }

  return obj;
}
