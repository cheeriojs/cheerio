import {
  type AnyNode,
  type Element,
  isDocument,
  isTag,
  isText,
} from 'domhandler';

/**
 * Check whether the text below a node doesn't count for an option.
 *
 * @private
 * @param node - A node inside an option.
 * @returns Whether to skip the node.
 */
function isSkipped(node: AnyNode): boolean {
  // The contents of a template. Nodes that code adds to the template do count.
  if (isDocument(node)) {
    return (node.parent as Element | null)?.name === 'template';
  }
  if (!isTag(node)) return false;
  const { name, namespace } = node;
  // MathML has no scripts, so a `script` there is an element like any other.
  if (name === 'script') {
    return namespace !== 'http://www.w3.org/1998/Math/MathML';
  }
  // With `cheerio/slim`, the contents of a template are its children.
  return name === 'img' || (name === 'template' && namespace === undefined);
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
    } else if ('children' in node && !isSkipped(node)) {
      for (let i = node.children.length - 1; i >= 0; i--) {
        stack.push(node.children[i]);
      }
    }
  }
  return text
    .replace(/[\t\n\f\r ]{2,}|[\t\n\f\r]/gu, ' ')
    .replace(/^ | $/gu, '');
}
