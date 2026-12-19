/**
 * Methods for getting and modifying attributes.
 *
 * @module cheerio/attributes
 */

import { type AnyNode, type Element, isDocument, isTag } from 'domhandler';
import { innerText, textContent } from 'domutils';
import type { Cheerio } from '../cheerio.js';
import { text } from '../static.js';
import { camelCase, cssCase, domEach } from '../utils.js';

const rspace = /\s+/;
const rhtmlSpace = /[\t\n\f\r ]/;
const rhtmlSpaces = /[\t\n\f\r ]+/;
const rindex = /^\d+$/;
const dataAttrPrefix = 'data-';

// Attributes that are booleans
const rboolean =
  /^(?:autofocus|autoplay|async|checked|controls|defer|disabled|hidden|loop|multiple|open|readonly|required|scoped|selected)$/i;
// Matches strings that look like JSON objects or arrays
const rbrace = /^{[\s\S]*}$|^\[[\s\S]*]$/;

// Tags whose `href`/`src` is resolved against `baseURI`
const hrefTags = new Set(['a', 'link']);
const srcTags = new Set(['img', 'iframe', 'audio', 'video', 'source']);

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

  return;
}

/**
 * Sets the value of an attribute. The attribute will be deleted if the value is
 * `null`.
 *
 * @private
 * @param el - The element to set the attribute on.
 * @param name - The attribute's name.
 * @param value - The attribute's value.
 */
function setAttr(el: Element, name: string, value: string | null) {
  if (value === null) {
    removeAttribute(el, name);
  } else {
    el.attribs[name] = `${value}`;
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
 * attribute. You may also pass a `map` and `function`.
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
    | ((this: Element, i: number, attrib: string) => string | null),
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
  values: Record<string, string | null>,
): Cheerio<T>;
export function attr<T extends AnyNode>(
  this: Cheerio<T>,
  name?: string | Record<string, string | null>,
  value?:
    | string
    | null
    | ((this: Element, i: number, attrib: string) => string | null),
): string | Cheerio<T> | undefined | Record<string, string> {
  // Set the value (with attr map support)
  if (typeof name === 'object' || value !== undefined) {
    if (typeof value === 'function') {
      if (typeof name !== 'string') {
        throw new TypeError('Bad combination of arguments.');
      }
      return domEach(this, (el, i) => {
        if (isTag(el)) setAttr(el, name, value.call(el, i, el.attribs[name]));
      });
    }
    return domEach(this, (el) => {
      if (!isTag(el)) return;

      if (typeof name === 'object') {
        for (const [objName, objValue] of Object.entries(name)) {
          setAttr(el, objName, objValue);
        }
      } else {
        if (typeof name !== 'string') {
          throw new TypeError('Bad combination of arguments.');
        }
        setAttr(el, name, value ?? null);
      }
    });
  }

  return arguments.length > 1
    ? this
    : getAttr(this[0], name, this.options.xmlMode);
}

/**
 * A live token list reflecting a space-separated attribute, mirroring the
 * DOMTokenList browsers expose for <output>'s `htmlFor`.
 *
 * @private
 */
/** Live token list returned by `prop('htmlFor')` on <output> elements. */
export interface TokenListProp {
  length: number;
  value: string;
  item(index: number): string | null;
  contains(token: string): boolean;
  add(...tokens: string[]): void;
  remove(...tokens: string[]): void;
  toggle(token: string, force?: boolean): boolean;
  replace(oldToken: string, newToken: string): boolean;
  forEach(
    callbackfn: (value: string, key: number, list: TokenListProp) => void,
    thisArg?: unknown,
  ): void;
  entries(): IterableIterator<[number, string]>;
  keys(): IterableIterator<number>;
  values(): IterableIterator<string>;
  toString(): string;
  toJSON(): string;
  [Symbol.iterator](): IterableIterator<string>;
  [index: number]: string | undefined;
}

function tokenError(name: string, message: string): Error {
  const err = new Error(message);
  Object.defineProperty(err, 'name', { value: name });
  return err;
}

/*
 * HTML attribute names are ASCII case-insensitive, but htmlparser2 can be
 * configured to preserve their original case. Resolve a canonical name to
 * the existing attribute's actual key so reflection does not miss it or
 * create a second attribute that differs only by case.
 */
function resolveAttributeName(el: Element, canonicalName: string): string {
  if (!el.attribs || Object.hasOwn(el.attribs, canonicalName)) {
    return canonicalName;
  }

  return (
    Object.keys(el.attribs).find(
      (name) => name.toLowerCase() === canonicalName,
    ) ?? canonicalName
  );
}

function validateToken(token: string): string {
  // DOMString conversion, as browsers apply to DOMTokenList arguments.
  token = `${token}`;
  if (token === '') {
    throw tokenError('SyntaxError', 'The token provided must not be empty.');
  }
  if (rhtmlSpace.test(token)) {
    throw tokenError(
      'InvalidCharacterError',
      `The token provided ('${token}') contains HTML space characters, which are not valid in tokens.`,
    );
  }
  return token;
}

class AttributeTokenList implements TokenListProp {
  // The proxy handed to callers, so callbacks receive the same object.
  private proxyRef?: TokenListProp;
  /*
   * Parsed-token cache, keyed by the resolved attribute name and its raw
   * value. Every access re-reads the attribute and only reparses when it
   * changed, so iteration stays live (mutations between steps are
   * observed) without reparsing on every step.
   */
  private cacheName?: string;
  private cacheRaw?: string;
  private cacheTokens?: string[];

  readonly [Symbol.toStringTag] = 'DOMTokenList';

  constructor(
    private readonly el: Element,
    private readonly attrName: string,
  ) {}

  private resolvedAttrName(): string {
    return resolveAttributeName(this.el, this.attrName);
  }

  private tokens(): readonly string[] {
    const name = this.resolvedAttrName();
    const raw = getAttr(this.el, name, false) ?? '';
    if (this.cacheTokens && this.cacheName === name && this.cacheRaw === raw) {
      return this.cacheTokens;
    }
    const tokens = [...new Set(raw.split(rhtmlSpaces).filter(Boolean))];
    this.cacheName = name;
    this.cacheRaw = raw;
    this.cacheTokens = tokens;
    return tokens;
  }

  private write(tokens: string[]): void {
    const name = this.resolvedAttrName();
    const raw = tokens.join(' ');
    /*
     * DOMTokenList update steps: an empty token set does not create the
     * attribute when it is absent (e.g. remove() of a missing token).
     */
    if (tokens.length > 0 || getAttr(this.el, name, false) !== undefined) {
      setAttr(this.el, name, raw);
    }
    this.cacheName = name;
    this.cacheRaw = raw;
    this.cacheTokens = [...tokens];
  }

  attachProxy(list: TokenListProp): void {
    this.proxyRef = list;
  }

  get length(): number {
    return this.tokens().length;
  }

  get value(): string {
    return getAttr(this.el, this.resolvedAttrName(), false) ?? '';
  }

  set value(value: string) {
    setAttr(this.el, this.resolvedAttrName(), `${value}`);
  }

  item(index: number): string | null {
    /*
     * WebIDL unsigned long conversion: NaN/infinity become 0, fractions
     * truncate, and the result wraps modulo 2^32.
     */
    const truncated = Math.trunc(index);
    const int = Number.isFinite(truncated) ? truncated : 0;
    const unsigned = ((int % 2 ** 32) + 2 ** 32) % 2 ** 32;
    return this.tokens()[unsigned] ?? null;
  }

  contains(token: string): boolean {
    /*
     * Convert before reading the tokens: DOMString conversion can run
     * user code (toString) that mutates the attribute, and the check
     * must observe the mutated value.
     */
    const converted = `${token}`;
    return this.tokens().includes(converted);
  }

  add(...tokens: string[]): void {
    tokens = tokens.map((token) => validateToken(token));
    const current = [...this.tokens()];
    for (const token of tokens) {
      if (!current.includes(token)) current.push(token);
    }
    this.write(current);
  }

  remove(...tokens: string[]): void {
    tokens = tokens.map((token) => validateToken(token));
    this.write(this.tokens().filter((token) => !tokens.includes(token)));
  }

  toggle(token: string, force?: boolean): boolean {
    token = validateToken(token);
    const current = this.tokens();
    const present = current.includes(token);
    if (force === true || (!present && force === undefined)) {
      if (!present) this.write([...current, token]);
      return true;
    }
    if (present) this.write(current.filter((t) => t !== token));
    return false;
  }

  replace(oldToken: string, newToken: string): boolean {
    oldToken = validateToken(oldToken);
    newToken = validateToken(newToken);
    const current = [...this.tokens()];
    const index = current.indexOf(oldToken);
    if (index === -1) return false;
    if (oldToken === newToken) {
      /*
       * Still run the update steps, so duplicates are normalised away:
       * replace() runs the update steps whenever the token is present,
       * serialising the deduplicated token set (DOM spec; jsdom and
       * browsers rewrite for="a  a b" to for="a b" here).
       */
      this.write(current);
      return true;
    }
    const newIndex = current.indexOf(newToken);
    if (newIndex === -1) {
      current[index] = newToken;
    } else if (newIndex > index) {
      /*
       * The replacement already exists later in the list: DOMTokenList
       * keeps the earlier of the two positions, so the new token takes
       * the old token's slot and its later occurrence is removed.
       */
      current[index] = newToken;
      current.splice(newIndex, 1);
    } else {
      // The replacement is earlier: it keeps its position.
      current.splice(index, 1);
    }
    this.write(current);
    return true;
  }

  forEach(
    callbackfn: (value: string, key: number, list: TokenListProp) => void,
    thisArg?: unknown,
  ): void {
    for (let i = 0; ; i++) {
      const current = this.tokens();
      if (i >= current.length) return;
      callbackfn.call(thisArg, current[i], i, this.proxyRef ?? this);
    }
  }

  *entries(): IterableIterator<[number, string]> {
    for (let i = 0; ; i++) {
      const current = this.tokens();
      if (i >= current.length) return;
      yield [i, current[i]];
    }
  }

  *keys(): IterableIterator<number> {
    for (let i = 0; ; i++) {
      if (i >= this.tokens().length) return;
      yield i;
    }
  }

  *values(): IterableIterator<string> {
    yield* this[Symbol.iterator]();
  }

  toString(): string {
    return this.value;
  }

  toJSON(): string {
    return this.value;
  }

  /*
   * Live iterator: like a browser DOMTokenList, each step reads the
   * current tokens, so mutations between steps are observed.
   */
  *[Symbol.iterator](): IterableIterator<string> {
    for (let i = 0; ; i++) {
      const current = this.tokens();
      if (i >= current.length) return;
      yield current[i];
    }
  }

  [index: number]: string | undefined;
}

// Browsers return the same token list object for an element every time.
const tokenLists = new WeakMap<Element, TokenListProp>();

function getTokenList(el: Element, attrName: string): TokenListProp {
  let list = tokenLists.get(el);
  if (!list) {
    const target = new AttributeTokenList(el, attrName);
    /*
     * Support indexed properties (list[0], `0 in list`, enumeration) like
     * a real DOMTokenList. Only the indices are own enumerable properties,
     * so serialising the list does not reach the element internals.
     */
    const isIndex = (obj: AttributeTokenList, prop: string | symbol) =>
      typeof prop === 'string' &&
      rindex.test(prop) &&
      String(Number(prop)) === prop &&
      Number(prop) < obj.length;
    const internals = new Set([
      'el',
      'attrName',
      'proxyRef',
      'cacheName',
      'cacheRaw',
      'cacheTokens',
    ]);
    list = new Proxy(target, {
      get(obj, prop) {
        if (typeof prop === 'string' && internals.has(prop)) return;
        if (isIndex(obj, prop)) {
          return obj.item(Number(prop)) ?? undefined;
        }
        // Getters must run on the target, not the proxy hiding internals.
        const value = Reflect.get(obj, prop, obj) as unknown;
        return typeof value === 'function'
          ? (value as (...args: unknown[]) => unknown).bind(obj)
          : value;
      },
      set(obj, prop, value) {
        /*
         * Only `value` is writable, like a browser DOMTokenList. Index
         * writes must not create fields on the target: they would stay
         * visible after the token is removed, while `length` and
         * iteration move on.
         */
        if (prop !== 'value') return false;
        // Setters (value) must run on the target, like the getters.
        return Reflect.set(obj, prop, value, obj);
      },
      preventExtensions() {
        /*
         * Like jsdom's DOMTokenList proxy: extension prevention is
         * refused, so the target stays extensible and the `ownKeys`
         * invariant (only live indices are reported) keeps holding.
         * Object.freeze/seal therefore throw instead of leaving a
         * non-extensible target whose keys cannot be enumerated.
         */
        return false;
      },
      defineProperty() {
        /*
         * No own properties can be defined: a non-configurable key on
         * the target would break the `ownKeys` proxy invariant, since
         * only the live indices are reported.
         */
        return false;
      },
      has(obj, prop) {
        if (typeof prop === 'string' && internals.has(prop)) return false;
        return isIndex(obj, prop) || Reflect.has(obj, prop);
      },
      getOwnPropertyDescriptor(obj, prop) {
        if (typeof prop === 'string' && internals.has(prop)) return;
        if (isIndex(obj, prop)) {
          return {
            value: obj.item(Number(prop)),
            writable: false,
            enumerable: true,
            configurable: true,
          };
        }
        return Reflect.getOwnPropertyDescriptor(obj, prop);
      },
      ownKeys(obj) {
        return Array.from({ length: obj.length }, (_v, i) => String(i));
      },
    });
    target.attachProxy(list);
    tokenLists.set(el, list);
  }
  return list;
}

const htmlNamespace = 'http://www.w3.org/1999/xhtml';
const svgNamespace = 'http://www.w3.org/2000/svg';
const mathmlNamespace = 'http://www.w3.org/1998/Math/MathML';

/*
 * Ancestors below which content is HTML again, even inside foreign
 * content. These are namespace-specific: the HTML integration points
 * (`foreignObject`, `desc` and `title`) only apply in SVG, while the
 * MathML text integration points and `annotation-xml` with an HTML
 * encoding only apply in MathML. A same-named element in the other
 * namespace (e.g. an SVG `mi`) is not an integration point.
 */
const svgIntegrationPoints = new Set(['foreignobject', 'desc', 'title']);
const mathmlTextIntegrationPoints = new Set(['mi', 'mo', 'mn', 'ms', 'mtext']);

/*
 * Breakout elements leave foreign content in the HTML parser, so parse5
 * gives them (and their descendants) the HTML namespace even when they
 * appear inside <svg>/<math>. Htmlparser2 keeps them nested, so the
 * ancestry walk treats them as HTML. `font` only breaks out with a
 * `color`, `face` or `size` attribute.
 */
const breakoutElements = new Set([
  'b',
  'big',
  'blockquote',
  'body',
  'br',
  'center',
  'code',
  'dd',
  'div',
  'dl',
  'dt',
  'em',
  'embed',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'head',
  'hr',
  'i',
  'img',
  'li',
  'listing',
  'menu',
  'meta',
  'nobr',
  'ol',
  'p',
  'pre',
  'ruby',
  's',
  'small',
  'span',
  'strong',
  'strike',
  'sub',
  'sup',
  'table',
  'tt',
  'u',
  'ul',
  'var',
]);

type ElementKind = 'html' | 'svg' | 'mathml' | 'other';

/*
 * Per-call memo for elementKind. A batch prop() write over nested
 * elements shares ancestor work through it, so the batch is linear in
 * the number of elements instead of quadratic in nesting depth. It is
 * never kept across calls: reparenting or attribute changes between
 * calls must not serve a stale kind.
 */
type ElementKindCache = WeakMap<Element, ElementKind>;

function namespaceKind(namespace: string): ElementKind {
  return namespace === htmlNamespace
    ? 'html'
    : namespace === svgNamespace
      ? 'svg'
      : namespace === mathmlNamespace
        ? 'mathml'
        : 'other';
}

/*
 * Which kind of element this is, for property reflection. parse5 sets
 * a namespace on every element; htmlparser2 (cheerio/slim) leaves it
 * unset even for SVG/MathML descendants, so there the kind is inferred
 * from foreign-content ancestry instead.
 *
 * An element's kind follows from its parent's kind and tag name, so
 * walk up to the nearest ancestor whose kind is already known (a
 * namespace, or the batch cache) and unwind, memoising each element
 * on the way. Integration points only change the kind of their
 * descendants: the point itself is still an SVG/MathML element, and
 * they only apply in their own namespace, so a same-named element in
 * the other namespace does not reset the context.
 */
function elementKind(el: Element, cache?: ElementKindCache): ElementKind {
  if (el.namespace) return namespaceKind(el.namespace);

  const chain: Element[] = [];
  let parentKind: ElementKind = 'html';
  let parent: Element | undefined;
  let node: AnyNode | null = el;
  while (node && isTag(node)) {
    if (node.namespace) {
      parentKind = namespaceKind(node.namespace);
      parent = node;
      break;
    }
    const cached = cache?.get(node);
    if (cached !== undefined) {
      parentKind = cached;
      parent = node;
      break;
    }
    chain.push(node);
    node = node.parent;
  }

  let kind = parentKind;
  for (let i = chain.length - 1; i >= 0; i--) {
    const current = chain[i];
    const tagName = current.name.toLowerCase();
    const parentTagName = parent?.name.toLowerCase() ?? '';
    if (tagName === 'svg') {
      kind = 'svg';
    } else if (tagName === 'math') {
      kind = 'mathml';
    } else if (parentKind === 'html' || parentKind === 'other') {
      kind = parentKind;
    } else if (
      breakoutElements.has(tagName) ||
      (tagName === 'font' &&
        !!current.attribs &&
        Object.keys(current.attribs).some((name) =>
          ['color', 'face', 'size'].includes(name.toLowerCase()),
        )) ||
      (parentKind === 'svg' && svgIntegrationPoints.has(parentTagName)) ||
      (parentKind === 'mathml' &&
        ((mathmlTextIntegrationPoints.has(parentTagName) &&
          tagName !== 'mglyph' &&
          tagName !== 'malignmark') ||
          (parentTagName === 'annotation-xml' &&
            parent !== undefined &&
            hasHtmlEncoding(parent))))
    ) {
      kind = 'html';
    } else {
      kind = parentKind;
    }
    cache?.set(current, kind);
    parentKind = kind;
    parent = current;
  }
  return kind;
}

/*
 * Whether an `annotation-xml` element declares an HTML encoding. The
 * attribute name is ASCII case-insensitive, so it may be preserved in
 * another case when lowerCaseAttributeNames is off; a missing attribs
 * object (hand-built slim trees) simply has no encoding.
 */
function hasHtmlEncoding(el: Element): boolean {
  const encoding =
    el.attribs?.[resolveAttributeName(el, 'encoding')]?.toLowerCase();
  return encoding === 'text/html' || encoding === 'application/xhtml+xml';
}

function isHtmlElement(el: Element, cache?: ElementKindCache): boolean {
  return elementKind(el, cache) === 'html';
}

/*
 * DOM properties that reflect an attribute under a different name.
 * `htmlFor` only exists on <label> and <output> in browsers; other
 * elements, and XML documents, keep the regular attribute path.
 */
function getPropAlias(
  el: Element,
  name: string,
  xmlMode?: boolean,
  cache?: ElementKindCache,
): string | undefined {
  if (xmlMode) return;
  /*
   * `className` is a string on HTML and MathML elements; on SVG
   * elements it is an `SVGAnimatedString`, so those keep the regular
   * property path.
   */
  if (name === 'className') {
    const kind = elementKind(el, cache);
    if (kind === 'html' || kind === 'mathml') {
      return resolveAttributeName(el, 'class');
    }
    return;
  }
  /*
   * HTML tag names are ASCII case-insensitive, but htmlparser2 can be
   * configured with lowerCaseTags: false, preserving e.g. <OUTPUT>.
   * Normalise before comparing (XML mode returned above and stays
   * case-sensitive).
   */
  const tagName = el.name.toLowerCase();
  if (
    name === 'htmlFor' &&
    isHtmlElement(el, cache) &&
    (tagName === 'label' || tagName === 'output')
  ) {
    return resolveAttributeName(el, 'for');
  }
  return;
}

/**
 * Gets a node's prop.
 *
 * @private
 * @category Attributes
 * @param el - Element to get the prop of.
 * @param name - Name of the prop.
 * @param xmlMode - Disable handling of special HTML attributes.
 * @param cache - Batch memo for element kinds.
 * @returns The prop's value.
 */
function getProp(
  el: Element,
  name: string,
  xmlMode?: boolean,
  cache: ElementKindCache = new WeakMap(),
): string | undefined | boolean | Element[keyof Element] | TokenListProp {
  // <output>.htmlFor is a live DOMTokenList, unlike <label>'s string.
  if (
    name === 'htmlFor' &&
    !xmlMode &&
    isHtmlElement(el, cache) &&
    el.name.toLowerCase() === 'output'
  ) {
    return getTokenList(el, 'for');
  }
  const alias = getPropAlias(el, name, xmlMode, cache);
  if (alias) {
    // Like the DOM, these properties default to the empty string.
    return getAttr(el, alias, xmlMode) ?? '';
  }
  return name in el && name !== 'name' && name !== 'type'
    ? // @ts-expect-error TS doesn't like us accessing the value directly here.
      (el[name] as string | undefined)
    : !xmlMode && rboolean.test(name)
      ? getAttr(el, name, false) !== undefined
      : getAttr(el, name, xmlMode);
}

/**
 * Sets the value of a prop.
 *
 * @private
 * @param el - The element to set the prop on.
 * @param name - The prop's name.
 * @param value - The new value.
 * @param xmlMode - Disable handling of special HTML attributes.
 * @param cache - Batch memo for element kinds.
 */
function setProp(
  el: Element,
  name: string,
  value: unknown,
  xmlMode?: boolean,
  cache?: ElementKindCache,
) {
  if (name === 'tagName' || name === 'nodeName') return;
  const alias = getPropAlias(el, name, xmlMode, cache);
  if (alias) {
    // Like the DOM, the value is stringified (null becomes "null").
    setAttr(el, alias, `${value as string}`);
    return;
  }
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
    );
  }
}

/** Parsed CSS style object returned by `prop('style')`. */
export interface StyleProp {
  length: number;
  [key: string]: string | number;
  [index: number]: string;
}
/**
 * Get a string representation of the element.
 *
 * @param name Name of the property.
 */
export function prop<T extends AnyNode>(
  this: Cheerio<T>,
  name: 'innerHTML' | 'outerHTML' | 'innerText' | 'textContent',
): string | null;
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
 * $('input[type="checkbox"]').prop('checked');
 * //=> false
 *
 * $('input[type="checkbox"]').prop('checked', true).val();
 * //=> ok
 * ```
 *
 * @param name - Name of the property.
 * @returns If `value` is specified the instance itself, otherwise the prop's
 *   value.
 * @see {@link https://api.jquery.com/prop/}
 */
// biome-ignore lint/style/useUnifiedTypeSignatures: Separate overloads needed for accurate docs
export function prop<T extends AnyNode>(
  this: Cheerio<T>,
  name: 'tagName' | 'nodeName' | 'name' | 'type' | 'className',
): string | undefined;
/**
 * Get the `htmlFor` property: a string on <label>, a live token list on
 * <output>.
 *
 * @param name - Name of the property.
 * @returns The property's value.
 */
export function prop<T extends AnyNode>(
  this: Cheerio<T>,
  name: 'htmlFor',
): string | TokenListProp | undefined;
/**
 * Set the `htmlFor` property. The callback receives the current value: a
 * string on <label>, a live token list on <output>.
 *
 * @param name - Name of the property.
 * @param value - Value to set the property to.
 * @returns The instance itself.
 */
export function prop<T extends AnyNode>(
  this: Cheerio<T>,
  name: 'htmlFor',
  value:
    | string
    | boolean
    | null
    | ((
        this: Element,
        i: number,
        prop: string | TokenListProp | undefined,
      ) => string | boolean),
): Cheerio<T>;
/**
 * Set the `className` property. The callback receives the current value.
 *
 * @param name - Name of the property.
 * @param value - Value to set the property to.
 * @returns The instance itself.
 */
export function prop<T extends AnyNode>(
  this: Cheerio<T>,
  name: 'className',
  value:
    | string
    | boolean
    | null
    | ((
        this: Element,
        i: number,
        prop: string | undefined,
      ) => string | boolean),
): Cheerio<T>;
/**
 * Resolve `href` or `src` of supported elements. Requires the `baseURI` option
 * to be set, and a global `URL` object to be part of the environment.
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
    | ((this: Element, i: number, prop: K) => Element[keyof Element]),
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
export function prop<T extends AnyNode, const K extends string>(
  this: Cheerio<T>,
  name: K,
  value:
    | string
    | boolean
    | null
    | ((
        this: Element,
        i: number,
        prop: 'htmlFor' extends K ? string | TokenListProp | undefined : string,
      ) => string | boolean),
): Cheerio<T>;
/**
 * Get a property of an element. Note that `htmlFor` on an <output> element
 * returns a live token list rather than a string.
 *
 * @param name - The property's name.
 * @returns The property's value.
 */
export function prop<T extends AnyNode, const K extends string>(
  this: Cheerio<T>,
  name: K,
): 'htmlFor' extends K ? string | TokenListProp : string;
/**
 * Get a property of an element, with a single explicit type argument
 * (e.g. `prop<Element>('customName')`).
 *
 * @param name - The property's name.
 * @returns The property's value.
 */
export function prop<T extends AnyNode>(
  this: Cheerio<T>,
  name: string,
): string | boolean | Element[keyof Element] | TokenListProp | undefined;
/**
 * Set a property of an element, with a single explicit type argument
 * (e.g. `prop<Element>('customName', 'value')`).
 *
 * @param name - The property's name.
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
    | ((
        this: Element,
        i: number,
        prop:
          | string
          | boolean
          | Element[keyof Element]
          | TokenListProp
          | undefined,
      ) => string | boolean),
): Cheerio<T>;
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
  | StyleProp
  | TokenListProp {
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
        return el.name.toUpperCase();
      }

      case 'href':
      case 'src': {
        if (!isTag(el)) return;
        const prop = el.attribs?.[name];

        if (
          typeof URL !== 'undefined' &&
          (name === 'href' ? hrefTags : srcTags).has(el.tagName) &&
          prop !== undefined &&
          this.options.baseURI
        ) {
          return new URL(prop, this.options.baseURI).href;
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
    if (typeof value === 'function') {
      if (typeof name === 'object') {
        throw new TypeError('Bad combination of arguments.');
      }
      /*
       * No batch cache here: the callback may reparent elements or
       * change the attributes elementKind reads between iterations.
       */
      return domEach(this, (el, i) => {
        if (isTag(el)) {
          setProp(
            el,
            name,
            value.call(el, i, getProp(el, name, this.options.xmlMode)),
            this.options.xmlMode,
          );
        }
      });
    }

    /*
     * Share ancestor work across the batch, unless the write itself
     * can change an element's kind (annotation-xml encoding, or the
     * attributes that make <font> break out of foreign content).
     */
    const cache: ElementKindCache | undefined =
      typeof name === 'object' &&
      Object.keys(name).some((key) =>
        ['encoding', 'color', 'face', 'size'].includes(key.toLowerCase()),
      )
        ? undefined
        : new WeakMap();
    return domEach(this, (el) => {
      if (!isTag(el)) return;

      if (typeof name === 'object') {
        for (const [key, val] of Object.entries(name)) {
          setProp(el, key, val, this.options.xmlMode, cache);
        }
      } else {
        setProp(el, name, value, this.options.xmlMode, cache);
      }
    });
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

  if (typeof name === 'object') Object.assign(elem.data, name);
  else if (typeof name === 'string' && value !== undefined) {
    elem.data[name] = value;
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

    const jsName = camelCase(domName.slice(dataAttrPrefix.length));

    if (!Object.hasOwn(data, jsName)) {
      data[jsName] = parseDataValue(domValue);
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
  const domName = dataAttrPrefix + cssCase(name);
  const data = (el.data ??= {});

  if (Object.hasOwn(data, name)) {
    return data[name];
  }

  if (Object.hasOwn(el.attribs, domName)) {
    data[name] = parseDataValue(el.attribs[domName]);
    return data[name];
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
        if (typeof name === 'object') setData(el, name);
        else setData(el, name, value);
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
 * Method for getting the value of the first element in the matched set (input,
 * select, or textarea). Note: Support for `map`, and `function` has not been
 * added yet.
 *
 * @category Attributes
 * @example
 *
 * ```js
 * $('input[type="text"]').val();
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
 * $('input[type="text"]').val('test').prop('outerHTML');
 * //=> <input type="text" value="test"/>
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
export function val<T extends AnyNode>(
  this: Cheerio<T>,
  value?: string | string[],
): string | string[] | Cheerio<T> | undefined {
  const querying = arguments.length === 0;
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
      return querying
        ? this.attr('value')
        : this.attr('value', value as string);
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
 * Splits a space-separated list of names to individual names.
 *
 * @category Attributes
 * @param names - Names to split.
 * @returns - Split names.
 */
function splitNames(names?: string): string[] {
  return names ? names.trim().split(rspace) : [];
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

  for (const attrName of attrNames) {
    domEach(this, (elem) => {
      if (isTag(elem)) removeAttribute(elem, attrName);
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
  return this.toArray().some((elem) => {
    const clazz = isTag(elem) && elem.attribs['class'];

    if (clazz && className.length > 0) {
      for (
        let idx = clazz.indexOf(className);
        idx > -1;
        idx = clazz.indexOf(className, idx + 1)
      ) {
        const end = idx + className.length;

        if (
          (idx === 0 || rspace.test(clazz[idx - 1])) &&
          (end === clazz.length || rspace.test(clazz[end]))
        ) {
          return true;
        }
      }
    }

    return false;
  });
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
 * @param value - Name of new class.
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/addClass/}
 */
export function addClass<T extends AnyNode, R extends ArrayLike<T>>(
  this: R,
  value?:
    | string
    | ((this: Element, i: number, className: string) => string | undefined),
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

  // Return if no value or not a string or function
  if (!value || typeof value !== 'string') return this;

  const classNames = value.split(rspace);
  const numElements = this.length;

  for (let i = 0; i < numElements; i++) {
    const el = this[i];
    // If selected element isn't a tag, move on
    if (!isTag(el)) continue;

    // If we don't already have classes — always set xmlMode to false here, as it doesn't matter for classes
    const className = getAttr(el, 'class', false);

    if (className) {
      let setClass = ` ${className} `;

      // Check if class already exists
      for (const cn of classNames) {
        const appendClass = `${cn} `;
        if (!setClass.includes(` ${appendClass}`)) setClass += appendClass;
      }

      setAttr(el, 'class', setClass.trim());
    } else {
      setAttr(el, 'class', classNames.join(' ').trim());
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
 * @param name - Name of the class. If not specified, removes all elements.
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/removeClass/}
 */
export function removeClass<T extends AnyNode, R extends ArrayLike<T>>(
  this: R,
  name?:
    | string
    | ((this: Element, i: number, className: string) => string | undefined),
): R {
  // Handle if value is a function
  if (typeof name === 'function') {
    return domEach(this, (el, i) => {
      if (isTag(el)) {
        removeClass.call([el], name.call(el, i, el.attribs['class'] || ''));
      }
    });
  }

  const classes = splitNames(name);
  const numClasses = classes.length;
  const removeAll = arguments.length === 0;

  return domEach(this, (el) => {
    if (!isTag(el)) return;

    if (removeAll) {
      // Short circuit the remove all case as this is the nice one
      el.attribs['class'] = '';
    } else {
      const elClasses = splitNames(el.attribs['class']);
      let changed = false;

      for (let j = 0; j < numClasses; j++) {
        const index = elClasses.indexOf(classes[j]);

        if (index !== -1) {
          elClasses.splice(index, 1);
          changed = true;

          /*
           * We have to do another pass to ensure that there are not duplicate
           * classes listed
           */
          j--;
        }
      }
      if (changed) {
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
 * $('.apple.green').toggleClass('fruit green red').prop('outerHTML');
 * //=> <li class="apple fruit red">Apple</li>
 *
 * $('.apple.green').toggleClass('fruit green red', true).prop('outerHTML');
 * //=> <li class="apple green fruit red">Apple</li>
 * ```
 *
 * @param value - Name of the class. Can also be a function.
 * @param stateVal - If specified the state of the class.
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/toggleClass/}
 */
export function toggleClass<T extends AnyNode, R extends ArrayLike<T>>(
  this: R,
  value?:
    | string
    | ((
        this: Element,
        i: number,
        className: string,
        stateVal?: boolean,
      ) => string),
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

  // Return if no value or not a string or function
  if (!value || typeof value !== 'string') return this;

  const classNames = value.split(rspace);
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
        // Otherwise remove but only if the item exists
        elementClasses.splice(index, 1);
      }
    }

    el.attribs['class'] = elementClasses.join(' ');
  }

  return this;
}
