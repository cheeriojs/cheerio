import type { Element } from 'domhandler';

/** The letters that become a hyphen and a small letter in CSS and `data-*` names. */
export const asciiUppercase: Readonly<RegExp> = /[A-Z]/gu;

/** The URI that parse5 sets on HTML elements. */
export const htmlUri = 'http://www.w3.org/1999/xhtml';

/**
 * Check whether an element is an HTML element. Elements without a URI, as
 * htmlparser2 builds them, count as HTML.
 *
 * @private
 * @param elem - The element.
 * @returns Whether the element is an HTML element.
 */
export function isHtmlElement(elem: Element): boolean {
  return (elem.namespace ?? htmlUri) === htmlUri;
}
