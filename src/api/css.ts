import { type AnyNode, type Element, isTag } from 'domhandler';

import type { Cheerio } from '../cheerio.js';
import { domEach } from '../utils.js';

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
    const styles = parse(el.attribs['style']);

    const val =
      typeof value === 'function' ? value.call(el, idx, styles[prop]) : value;

    if (val === '') {
      delete styles[prop];
    } else if (val != null) {
      styles[prop] = val;
    }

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

  const styles = parse(el.attribs['style']);
  if (typeof prop === 'string') {
    return styles[prop];
  }
  if (Array.isArray(prop)) {
    const newStyles: Record<string, string> = {};
    for (const item of prop) {
      if (styles[item] != null) {
        if (item === '__proto__') {
          // A plain write to `__proto__` would set the prototype.
          Object.defineProperty(newStyles, item, {
            value: styles[item],
            enumerable: true,
            writable: true,
            configurable: true,
          });
        } else {
          newStyles[item] = styles[item];
        }
      }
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

const cssEscapeWhitespace = String.raw`(?:\r\n|[\t\n\f\r ])`;

// Backslash pairs leave the final backslash free to start an escape.
const precedingCssEscape = String.raw`(?<!\\)(?:\\\\)*\\(?:[^\n\f\r]|[\da-f]{1,6}${cssEscapeWhitespace})`;

// NUL becomes a name character. # and @ start hash and at-keyword tokens.
const urlTokenBoundary = String.raw`(?<![-\w\\\0#@\u{80}-\u{10FFFF}]|${precedingCssEscape})`;

/**
 * Match an ASCII letter literally or as a CSS escape.
 *
 * @param letter - The lowercase ASCII letter.
 * @param hex - The two-digit escape pattern for either case.
 * @returns A regex fragment matching the letter.
 */
function cssEscapedLetter(letter: string, hex: string): string {
  return String.raw`(?:${letter}|\\(?:0{0,4}${hex}${cssEscapeWhitespace}?|${letter}))`;
}

const urlName =
  cssEscapedLetter('u', '[57]5') +
  cssEscapedLetter('r', '[57]2') +
  cssEscapedLetter('l', '[46]c');

/** The opening parenthesis of an unquoted URL token. */
const rUrlToken = new RegExp(
  String.raw`(?<=${urlTokenBoundary}${urlName})\((?![\t\n\f\r ]*["'])`,
  'iuy',
);

/** The digits and optional whitespace of a hexadecimal escape. */
const rHexEscape = new RegExp(
  String.raw`[\da-f]{1,6}${cssEscapeWhitespace}?`,
  'iy',
);

/**
 * What can hide a semicolon: quotes, escapes, comments, and parentheses that
 * contain a semicolon or nested parentheses.
 */
const rHidesSemicolon = /["'\\]|\/\*|\([^();]*[;(]/;

/**
 * Split a `style` attribute into individual declarations. Semicolons inside
 * quoted strings, comments, or parentheses (as in
 * `url("data:image/svg+xml;utf8,...")`) do not terminate a declaration.
 *
 * @param styles - Styles to be split.
 * @returns The individual declarations.
 */
function splitDeclarations(styles: string): string[] {
  // Short styles are faster through the loop than through the check and `split`.
  if (styles.length > 64 && !rHidesSemicolon.test(styles)) {
    return styles.split(';');
  }

  const declarations: string[] = [];

  let quote: string | undefined;
  let url = false;
  let hasEscape = false;
  let depth = 0;
  let start = 0;

  for (let i = 0; i < styles.length; i++) {
    const char = styles[i];

    if (url) {
      // Unquoted URL tokens consume comment and quote characters as raw text.
      if (char === '\\') {
        i++; // Skip the escaped character.
      } else if (char === ')') {
        url = false;
      }

      continue;
    }

    if (quote !== undefined) {
      if (char === '\\') {
        rHexEscape.lastIndex = i + 1;
        if (rHexEscape.test(styles)) {
          // The whitespace after the digits belongs to the escape.
          i = rHexEscape.lastIndex - 1;
        } else {
          i++; // Skip the escaped character.
          if (styles[i] === '\r' && styles[i + 1] === '\n') i++; // CRLF is one.
        }
      } else if (
        // Direct comparisons, as this runs for every character of a quoted value.
        // eslint-disable-next-line unicorn/prefer-includes-over-repeated-comparisons
        char === quote ||
        // An unescaped newline ends a bad string.
        char === '\n' ||
        char === '\r' ||
        char === '\f'
      ) {
        quote = undefined;
      }

      continue;
    }

    if (char === '\\') {
      hasEscape = true;
      i++; // Skip escaped characters outside of quotes, such as `\\;`.
      continue;
    }

    if (char === '/' && styles[i + 1] === '*') {
      // Skip CSS comments; they may contain semicolons.
      const end = styles.indexOf('*/', i + 2);
      i = end === -1 ? styles.length : end + 1;
      continue;
    }

    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }

    if (char === '(') {
      // Unless it is escaped, the identifier `url` ends in `l` or `L`.
      const last = styles[i - 1];
      if (hasEscape || last === 'l' || last === 'L') {
        rUrlToken.lastIndex = i;
        url = rUrlToken.test(styles);
      }
      if (!url) depth++;
      continue;
    }

    if (char === ')') {
      if (depth > 0) depth--;
      continue;
    }

    if (char === ';' && depth === 0) {
      declarations.push(styles.slice(start, i));
      start = i + 1;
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
 * @returns The parsed styles.
 */
function parse(styles: string): Record<string, string> {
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
      obj[key] = str.slice(n + 1).trim();
    }
  }

  return obj;
}
