import { type AnyNode, type Element, isTag, isText } from 'domhandler';

import { htmlUri } from './constants.js';

/**
 * Check whether the text below an element doesn't count for an option.
 *
 * @private
 * @param elem - An element inside an option.
 * @returns Whether to skip the element.
 */
function isSkipped(elem: Element): boolean {
  const { name, namespace = htmlUri } = elem;
  // MathML has no scripts, so a `script` there is an element like any other.
  if (name === 'script') {
    return namespace !== 'http://www.w3.org/1998/Math/MathML';
  }
  // In the DOM, the contents of a template aren't below it.
  return name === 'img' || (name === 'template' && namespace === htmlUri);
}

/**
 * Get the text of an HTML `option` as the DOM does, with ASCII whitespace
 * stripped and collapsed.
 *
 * @private
 * @param option - The option.
 * @returns The option's text.
 * @see {@link https://html.spec.whatwg.org/multipage/form-elements.html#get-html-aware-text-content}
 */
export function getOptionText(option: Element): string {
  const stack: AnyNode[] = [option];
  let text = '';
  for (let node = stack.pop(); node; node = stack.pop()) {
    if (isText(node)) {
      text += node.data;
    } else if ('children' in node && !(isTag(node) && isSkipped(node))) {
      for (let i = node.children.length - 1; i >= 0; i--) {
        stack.push(node.children[i]);
      }
    }
  }
  return text.replace(/[\t\n\f\r ]{2,}|[\t\n\f\r]/g, ' ').replace(/^ | $/g, '');
}
