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
    prop = normalizeName(prop);

    const val =
      typeof value === 'function' ? value.call(el, idx, styles[prop]) : value;

    if (val === '') {
      delete styles[prop];
    } else if (val != null) {
      delete styles[prop];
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
    return styles[normalizeName(prop)];
  }
  if (Array.isArray(prop)) {
    const newStyles: Record<string, string> = {};
    for (const item of prop) {
      const value = styles[normalizeName(item)];
      if (value != null) {
        if (item === '__proto__') {
          // A plain write to `__proto__` would set the prototype.
          Object.defineProperty(newStyles, item, {
            value,
            enumerable: true,
            writable: true,
            configurable: true,
          });
        } else {
          newStyles[item] = value;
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
    (str, prop) => `${str}${str ? ' ' : ''}${escapeName(prop)}: ${obj[prop]};`,
    '',
  );
}

const UPPERCASE_RE = /[A-Z]/g;
const ESCAPE_RE = /\\(?:([\dA-Fa-f]{1,6})[ \t\n\f\r]?|(.))/g;
const IDENT_CHAR_RE = /[-\w]/;
const CSS_SPACE_RE = /[ \t\n\f\r]/;

/**
 * Trim CSS whitespace only. `String.prototype.trim` also drops U+00A0, which
 * is an identifier character in CSS.
 *
 * @private
 * @param value - The text to trim.
 * @returns The trimmed text.
 */
function trimCssSpace(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && CSS_SPACE_RE.test(value[start])) start++;
  while (end > start && CSS_SPACE_RE.test(value[end - 1])) end--;
  return value.slice(start, end);
}

/**
 * Trim trailing CSS whitespace.
 *
 * @private
 * @param value - The text to trim.
 * @returns The text without trailing CSS whitespace.
 */
function trimEndCssSpace(value: string): string {
  let end = value.length;
  while (end > 0 && CSS_SPACE_RE.test(value[end - 1])) end--;
  return value.slice(0, end);
}

/**
 * Escape a normalized name for serialization, so a `;` decoded from `\3b`
 * stays part of the property name instead of becoming declaration syntax.
 *
 * @private
 * @param name - The normalized property name.
 * @returns The name as a CSS identifier.
 */
function escapeName(name: string): string {
  let result = '';
  for (const char of name) {
    const code = char.codePointAt(0) ?? 0;
    const invalidStart =
      code >= 0x30 && code <= 0x39 && (result === '' || result === '-');
    result +=
      !invalidStart &&
      (IDENT_CHAR_RE.test(char) || (code > 0x7f && char.trim() !== ''))
        ? char
        : `\\${code.toString(16)} `;
  }
  return result;
}

/**
 * Decode CSS identifier escapes so `\63 olor` and `c\olor` read as `color`.
 *
 * @private
 * @param name - The property name.
 * @returns The decoded name.
 */
function decodeEscapes(name: string): string {
  if (!name.includes('\\')) return name;
  return name.replace(
    ESCAPE_RE,
    (_match, hex: string | undefined, char: string | undefined) => {
      if (hex === undefined) return char ?? '';
      const code = Number.parseInt(hex, 16);
      return String.fromCodePoint(code <= 0x10_ff_ff ? code : 0xff_fd);
    },
  );
}

/**
 * Lowercase the ASCII letters of a property name. CSS property names are ASCII
 * case-insensitive; custom properties (`--foo`) are case-sensitive.
 *
 * @private
 * @param name - The property name.
 * @returns The normalized name.
 */
function normalizeName(name: string): string {
  /*
   * Names are compared without comments or escapes: `\63 olor` is `color` and
   * `\--Theme` is the custom property `--Theme`. Custom properties keep their
   * case; every other name is lowercased.
   */
  const decoded = decodeEscapes(trimCssSpace(stripComments(name)));
  if (decoded.startsWith('--')) return decoded;
  return decoded.replace(UPPERCASE_RE, (letter) => letter.toLowerCase());
}

/**
 * Check whether `index` starts an unquoted `url(` token.
 *
 * @private
 * @param value - The declaration value.
 * @param index - Position to check.
 * @returns Whether a `url(` token starts there.
 */
function isUrlToken(value: string, index: number): boolean {
  if (value.slice(index, index + 4).toLowerCase() !== 'url(') return false;
  if (index === 0) return true;
  const prev = value[index - 1];
  return prev !== '\\' && !IDENT_CHAR_RE.test(prev);
}

/**
 * Find the end of an unquoted `url(` token. Comment markers inside it belong
 * to the URL, so the token is copied as is.
 *
 * @private
 * @param value - The declaration value.
 * @param index - Position of the `u` in `url(`.
 * @returns Index of the closing `)`, `-1` when the url runs to the end of the
 * value, or `null` when a quote follows `url(`.
 */
function urlTokenEnd(value: string, index: number): number | null {
  let i = index + 4;
  while (i < value.length && CSS_SPACE_RE.test(value[i])) i++;
  if (value[i] === '"' || value[i] === "'") return null;
  for (; i < value.length; i++) {
    if (value[i] === '\\') {
      i++;
      continue;
    }
    if (value[i] === ')') return i;
  }
  return -1;
}

/**
 * Remove CSS comments from a declaration value, leaving quoted text alone.
 *
 * @private
 * @param value - The declaration value.
 * @returns The value without comments.
 */
function stripComments(value: string): string {
  let result = '';
  let quote = '';
  for (let i = 0; i < value.length; i++) {
    const char = value[i];
    if (quote) {
      if (char === '\\') {
        result += char;
        if (i + 1 < value.length) {
          result += value[i + 1];
          i++;
        }
        continue;
      }
      if (char === quote) quote = '';
    } else if (char === '\\') {
      // An escape outside a string does not open one: `url(a\"b.png)`.
      result += char;
      if (i + 1 < value.length) {
        result += value[i + 1];
        i++;
      }
      continue;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (isUrlToken(value, i)) {
      const end = urlTokenEnd(value, i);
      if (end === -1) {
        // An unterminated url runs to the end of the value.
        return result + value.slice(i);
      }
      if (end !== null) {
        result += value.slice(i, end + 1);
        i = end;
        continue;
      }
    } else if (char === '/' && value[i + 1] === '*') {
      const end = value.indexOf('*/', i + 2);
      if (end === -1) break;
      i = end + 1;
      result += ' ';
      continue;
    }
    result += char;
  }
  return result;
}

/**
 * Check whether a declaration value ends in `!important`, allowing comments.
 *
 * @private
 * @param value - The declaration value.
 * @returns Whether the value is important.
 */
function isImportant(value: string): boolean {
  const cleaned = trimCssSpace(stripComments(value));
  const bang = cleaned.lastIndexOf('!');
  if (bang === -1) return false;
  // An odd number of backslashes escapes the `!` (`literal\!important`).
  let backslashes = 0;
  for (let i = bang - 1; i >= 0 && cleaned[i] === '\\'; i--) {
    backslashes++;
  }
  if (backslashes % 2 === 1) return false;
  // `important` may itself be written with escapes (`!impor\74 ant`).
  return (
    decodeEscapes(trimCssSpace(cleaned.slice(bang + 1))).toLowerCase() ===
    'important'
  );
}

/**
 * Find the `:` of a declaration outside comments and quoted text.
 *
 * @private
 * @param value - One `;`-separated fragment of the style.
 * @returns The index of the colon, or -1.
 */
function declarationColon(value: string): number {
  let quote = '';
  for (let i = 0; i < value.length; i++) {
    const char = value[i];
    if (quote) {
      if (char === '\\') {
        i++;
      } else if (char === quote) {
        quote = '';
      }
    } else if (char === '\\') {
      i++;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === '/' && value[i + 1] === '*') {
      const end = value.indexOf('*/', i + 2);
      if (end === -1) return -1;
      i = end + 1;
    } else if (char === ':') {
      return i;
    }
  }
  return -1;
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
 * @returns The parsed styles.
 */
function parse(styles: string): Record<string, string> {
  styles = trimCssSpace(styles || '');

  if (!styles) return Object.create(null) as Record<string, string>;

  // No prototype, so names like `constructor` or `__proto__` are plain keys.
  const obj = Object.create(null) as Record<string, string>;
  const priorities = Object.create(null) as Record<string, boolean>;

  /*
   * Values may contain `;` (data URLs), so a declaration is assembled from its
   * fragments before priorities are compared.
   */
  const declarations: { name: string; value: string; important: boolean }[] =
    [];
  let current: { name: string; value: string; important: boolean } | undefined;

  for (const str of splitDeclarations(styles)) {
    const n = declarationColon(str);
    // If there is no :, or if it is the first/last character, add to the previous item's value
    if (n < 1 || n === str.length - 1) {
      const trimmed = trimEndCssSpace(str);
      if (trimmed.length > 0 && current !== undefined) {
        current.value += `;${trimmed}`;
      }
    } else {
      current = {
        name: normalizeName(str.slice(0, n)),
        value: str.slice(n + 1).trim(),
        important: false,
      };
      declarations.push(current);
    }
  }

  for (const declaration of declarations) {
    declaration.important = isImportant(declaration.value);
    /*
     * An `!important` declaration wins over a later declaration of the same
     * property, whatever the casing; otherwise the later one wins.
     */
    if (priorities[declaration.name] && !declaration.important) continue;
    delete obj[declaration.name];
    obj[declaration.name] = declaration.value;
    priorities[declaration.name] = declaration.important;
  }

  return obj;
}
