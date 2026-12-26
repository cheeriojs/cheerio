import { type AnyNode, type Element, isTag } from 'domhandler';

import type { Cheerio } from '../cheerio.js';
import { domEach } from '../utils.js';

const rmsPrefix = /^ms(?=[A-Z])/;
const rwebkitPrefix = /^webkit(?=[A-Z])/;
const rmozPrefix = /^moz(?=[A-Z])/;
const rupperCase = /[A-Z]/g;
const rcamelCase = /[a-z][A-Z]/;
/*
 * Opera camelCase names (`OTransform`); all-uppercase names (`OPACITY`)
 * are plain property names and must not match.
 */
const roperaPrefix = /^O[A-Z][a-z]/;
/*
 * Capitalized vendor names (`WebkitTransform`, `MozTransform`,
 * `MsTransform`, `KhtmlTransform`); other PascalCase names are not
 * vendor names and must not gain a leading dash.
 */
const rcapitalizedVendor = /^(?:Webkit|Moz|Ms|Khtml)[A-Z]/;
const rcapitalized = /^[A-Z]/;
const rhyphenLower = /-([a-z])/g;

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
    const name = normalizeProp(prop);

    const alternates = camelCaseNames(name);
    const val =
      typeof value === 'function'
        ? value.call(
            el,
            idx,
            styles[prop] ?? styles[name] ?? alternateValue(styles, alternates),
          )
        : value;

    if (val === '') {
      delete styles[name];
      delete styles[prop];
      for (const alternate of alternates) delete styles[alternate];
    } else if (val != null) {
      if (name !== prop) delete styles[prop];
      for (const alternate of alternates) {
        if (alternate !== name) delete styles[alternate];
      }
      styles[name] = val;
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
    const name = normalizeProp(prop);
    return (
      styles[prop] ??
      styles[name] ??
      alternateValue(styles, camelCaseNames(name))
    );
  }
  if (Array.isArray(prop)) {
    const newStyles: Record<string, string> = {};
    for (const item of prop) {
      const name = normalizeProp(item);
      const value =
        styles[item] ??
        styles[name] ??
        alternateValue(styles, camelCaseNames(name));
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
 * Convert a property name to the hyphenated form used in the `style`
 * attribute. Like jQuery, `css()` accepts camelCase names (`fontSize`) as
 * well as hyphenated ones (`font-size`). Only names that mix lower and upper
 * case are converted, and already-hyphenated names are left unchanged, so
 * names that worked before (`FONT-SIZE`, `font-Size`, `font-sIze`,
 * `COLOR`, `FontSize`) keep working as-is; only capitalized vendor
 * names (`WebkitTransform`) gain the leading dash; custom properties (`--my-color`) are
 * case-sensitive and are left untouched.
 *
 * @private
 * @param prop - Name of the property.
 * @returns The hyphenated property name.
 */
function normalizeProp(prop: string): string {
  if (
    prop.startsWith('--') ||
    prop.includes('-') ||
    !(rcamelCase.test(prop) || roperaPrefix.test(prop)) ||
    (rcapitalized.test(prop) &&
      !rcapitalizedVendor.test(prop) &&
      !roperaPrefix.test(prop))
  ) {
    return prop;
  }
  if (prop === 'cssFloat') return 'float';
  return prop
    .replace(rmsPrefix, '-ms')
    .replace(rwebkitPrefix, '-webkit')
    .replace(rmozPrefix, '-moz')
    .replace(rupperCase, (letter) => `-${letter.toLowerCase()}`);
}

/**
 * The camelCase spellings of a hyphenated property name, as an earlier
 * `css()` call may have written them into the `style` attribute. Reads
 * fall back to them and writes remove them, whichever spelling the
 * caller used. Vendor prefixes have two spellings (`webkitTransform`
 * and the legacy `WebkitTransform`); both are kept.
 *
 * @private
 * @param name - Hyphenated name of the property.
 * @returns The camelCase spellings.
 */
function camelCaseNames(name: string): string[] {
  if (name.startsWith('--')) return [name];
  if (name === 'float') return ['cssFloat'];
  const camel = name.replace(rhyphenLower, (_match, letter: string) =>
    letter.toUpperCase(),
  );
  /*
   * Vendor prefixes camelCase with a lowercase vendor name:
   * `-ms-transform` -> `msTransform`, `-webkit-transform` ->
   * `webkitTransform`, `-moz-transform` -> `mozTransform`. The
   * capitalized forms (`MsTransform`, `WebkitTransform`,
   * `MozTransform`) normalize to the same property, so declarations
   * written with them are aliases too.
   */
  let alias = camel;
  if (name.startsWith('-ms-') && camel.startsWith('Ms')) {
    alias = `ms${camel.slice(2)}`;
  } else if (name.startsWith('-webkit-') && camel.startsWith('Webkit')) {
    alias = `webkit${camel.slice(6)}`;
  } else if (name.startsWith('-moz-') && camel.startsWith('Moz')) {
    alias = `moz${camel.slice(3)}`;
  }
  /*
   * Keep an alias only if it normalizes back to `name`. This rejects
   * e.g. `font-Size` for `font--size`, and `msTransform` for
   * `ms-transform` (it is the camelCase form of `-ms-transform`).
   */
  const names = [...new Set([alias, camel])].filter(
    (candidate) => normalizeProp(candidate) === name,
  );
  return names.length > 0 ? names : [name];
}

/**
 * The value of the first alternate spelling present in `styles`.
 *
 * @private
 * @param styles - Parsed styles.
 * @param alternates - Alternate spellings to look up.
 * @returns The value, if any alternate is present.
 */
function alternateValue(
  styles: Record<string, string>,
  alternates: string[],
): string | undefined {
  const alternate = alternates.find((candidate) => candidate in styles);
  return alternate === undefined ? undefined : styles[alternate];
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

  for (const str of styles.split(';')) {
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
