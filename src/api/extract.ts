import type { AnyNode, Element } from 'domhandler';
import type { Cheerio } from '../cheerio.js';
import type { StyleProp, TokenListProp } from './attributes.js';

type ExtractDescriptorFn = (
  el: Element,
  key: string,
  // TODO: This could be typed with ExtractedMap
  obj: Record<string, unknown>,
) => unknown;

interface ExtractDescriptor {
  selector: string;
  value?: string | ExtractDescriptorFn | ExtractMap;
}

type ExtractValue = string | ExtractDescriptor | [string | ExtractDescriptor];

/** Descriptor map used by {@link extract}. */
export type ExtractMap = Record<string, ExtractValue>;

/*
 * `prop(value)` returns a token list only for `htmlFor` on <output> and a
 * style object only for `style`, so a literal property name keeps the
 * precise string type. Any value type that permits `htmlFor`/`style` (a
 * plain `string`, a template literal type, a union) includes those types.
 */
type ExtractedPropValue<U> = 'htmlFor' extends U
  ? 'style' extends U
    ? string | TokenListProp | StyleProp | undefined
    : string | TokenListProp | undefined
  : 'style' extends U
    ? string | StyleProp | undefined
    : string | undefined;

/*
 * The result for a descriptor `value`. An absent/undefined value falls
 * back to the `textContent` default at runtime, so `undefined` in the
 * declared type contributes `string | undefined`. Distributes over
 * unions, so optional values (`value?: 'htmlFor'`, `value?: string`,
 * optional callbacks/nested maps) keep their possible result types.
 */
type ExtractedDescriptorValue<U> = U extends undefined
  ? string | undefined
  : U extends ExtractMap
    ? ExtractedMap<U> | undefined
    : U extends ExtractDescriptorFn
      ? ReturnType<U> | undefined
      : ExtractedPropValue<U>;

type ExtractedValue<V extends ExtractValue> = V extends readonly [
  string | ExtractDescriptor,
]
  ? NonNullable<ExtractedValue<V[0]>>[]
  : V extends string
    ? string | undefined
    : V extends ExtractDescriptor
      ? V extends { value: infer U }
        ? U extends ExtractMap
          ? ExtractedMap<U> | undefined
          : U extends ExtractDescriptorFn
            ? ReturnType<U> | undefined
            : ExtractedPropValue<U>
        : 'value' extends keyof V
          ? // Optional value: may be absent (textContent default) or present.
            ExtractedDescriptorValue<V['value']>
          : // No value: the `textContent` default.
            string | undefined
      : never;

/** Result type computed from an {@link ExtractMap}. */
export type ExtractedMap<M extends ExtractMap> = {
  -readonly [key in keyof M]: ExtractedValue<M[key]>;
};

function getExtractDescr(
  descr: string | ExtractDescriptor,
): Required<ExtractDescriptor> {
  if (typeof descr === 'string') {
    return { selector: descr, value: 'textContent' };
  }

  return {
    selector: descr.selector,
    value: descr.value ?? 'textContent',
  };
}

/**
 * Extract multiple values from a document, and store them in an object.
 *
 * @param map - An object containing key-value pairs. The keys are the names of
 *   the properties to be created on the object, and the values are the
 *   selectors to be used to extract the values.
 * @returns An object containing the extracted values.
 */
export function extract<const M extends ExtractMap, T extends AnyNode>(
  this: Cheerio<T>,
  map: M,
): ExtractedMap<M> {
  const ret: Record<string, unknown> = {};

  for (const key in map) {
    if (!Object.hasOwn(map, key)) continue;
    const descr = map[key];
    const isArray = Array.isArray(descr);

    const { selector, value } = getExtractDescr(isArray ? descr[0] : descr);

    const fn: ExtractDescriptorFn =
      typeof value === 'function'
        ? value
        : typeof value === 'string'
          ? (el: Element) => this._make(el).prop(value)
          : (el: Element) => this._make(el).extract(value);

    if (isArray) {
      ret[key] = this._findBySelector(selector, Number.POSITIVE_INFINITY)
        .toArray()
        .map((el) => fn(el, key, ret))
        .filter((value) => value != null);
    } else {
      const $ = this._findBySelector(selector, 1);
      ret[key] = $.length > 0 ? fn($[0], key, ret) : undefined;
    }
  }

  return ret as ExtractedMap<M>;
}
