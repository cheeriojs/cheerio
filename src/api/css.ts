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
    (str, prop) => `${str}${str ? ' ' : ''}${prop}: ${obj[prop]};`,
    '',
  );
}

const UPPERCASE_RE = /[A-Z]/g;
const IMPORTANT_RE = /!\s*important\s*$/i;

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
   * Custom properties are case-sensitive, and an escaped first dash (`\--x`)
   * still names one, so names with escapes are kept as written.
   */
  if (name.startsWith('--') || name.includes('\\')) return name;
  return name.replace(UPPERCASE_RE, (letter) => letter.toLowerCase());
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
    } else if (char === '"' || char === "'") {
      quote = char;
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
  return IMPORTANT_RE.test(stripComments(value));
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
  const priorities: Record<string, boolean> = Object.create(null);

  /*
   * Values may contain `;` (data URLs), so a declaration is assembled from its
   * fragments before priorities are compared.
   */
  const declarations: { name: string; value: string; important: boolean }[] =
    [];
  let current: { name: string; value: string; important: boolean } | undefined;

  for (const str of styles.split(';')) {
    const n = str.indexOf(':');
    // If there is no :, or if it is the first/last character, add to the previous item's value
    if (n < 1 || n === str.length - 1) {
      const trimmed = str.trimEnd();
      if (trimmed.length > 0 && current !== undefined) {
        current.value += `;${trimmed}`;
      }
    } else {
      current = {
        name: normalizeName(str.slice(0, n).trim()),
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
