import {
  type AnyNode,
  isDocument as checkIsDocument,
  Document,
  type ParentNode,
} from 'domhandler';

import { detach } from './api/detach.js';
import type { InternalOptions } from './options.js';

/**
 * Get the parse function with options.
 *
 * @param parser - The parser function.
 * @returns The parse function with options.
 */
export function getParse(
  parser: (
    content: string,
    options: InternalOptions,
    isDocument: boolean,
    context: ParentNode | null,
  ) => Document,
) {
  /**
   * Parse a HTML string or a node.
   *
   * @param content - The HTML string or node.
   * @param options - The parser options.
   * @param isDocument - If `content` is a document.
   * @param context - The context node in the DOM tree.
   * @returns The parsed document node.
   */
  return function parse(
    content: string | Document | AnyNode | AnyNode[] | Buffer,
    options: InternalOptions,
    isDocument: boolean,
    context: ParentNode | null,
  ): Document {
    if (typeof Buffer !== 'undefined' && Buffer.isBuffer(content)) {
      content = content.toString();
    }

    if (typeof content === 'string') {
      return parser(content, options, isDocument, context);
    }

    // `load($.root().get())` passes a document in an array: use it as the root instead of moving it below a new one.
    if (
      Array.isArray(content) &&
      content.length === 1 &&
      checkIsDocument(content[0])
    ) {
      content = content[0];
    }

    const doc = content as AnyNode | AnyNode[] | Document;

    if (!Array.isArray(doc) && checkIsDocument(doc)) {
      // If `doc` is already a root, just return it
      return doc;
    }

    // Add content to new root element
    const root = new Document([]);

    // Update the DOM using the root
    update(doc, root);

    return root;
  };
}

/**
 * Update the dom structure, for one changed layer.
 *
 * @param newChilds - The new children.
 * @param parent - The new parent.
 * @returns The parent node.
 */
export function update(
  newChilds: AnyNode[] | AnyNode,
  parent: ParentNode | null,
): ParentNode | null {
  // Normalize
  const arr = Array.isArray(newChilds) ? newChilds : [newChilds];

  let isElsewhere = false;
  for (const node of arr) {
    // The old children of `parent` are replaced as a whole; the array can be the caller's.
    if (node.parent && node.parent !== parent && node.parent.children !== arr) {
      isElsewhere = true;
    } else {
      // `arr` can be `parent`'s own children, which are not repeats.
      node.prev = node.next = node.parent = null;
    }
  }
  // Cleanly remove the other nodes from their previous structures.
  if (isElsewhere) detach(arr);

  // Update parent
  if (parent) {
    parent.children = linkNodes(arr, parent, null, null);
  } else {
    parent = null;
  }

  return parent;
}

/**
 * Link nodes into `parent` between `prev` and `next`, from the end, so a
 * node given twice keeps its last position, as in the DOM.
 *
 * @param nodes - The nodes to link. None is a child of `parent` yet, so one
 *   that is has been linked already.
 * @param parent - The new parent.
 * @param prev - The node before the new ones.
 * @param next - The node after the new ones.
 * @returns `nodes`, or the linked nodes in a new array if `nodes` had repeats.
 */
export function linkNodes(
  nodes: AnyNode[],
  parent: ParentNode,
  prev: AnyNode | null,
  next: AnyNode | null,
): AnyNode[] {
  let hasRepeats = false;
  let following = next;
  for (let idx = nodes.length - 1; idx >= 0; idx--) {
    const node = nodes[idx];
    if (node.parent === parent) {
      hasRepeats = true;
      continue;
    }
    node.parent = parent;
    node.next = following;
    if (following) following.prev = node;
    following = node;
  }

  // `nodes` can be the caller's array; `replaceWith` compares it between targets.
  let linked = nodes;
  if (hasRepeats) {
    linked = [];
    for (let node = following; node && node !== next; node = node.next) {
      linked.push(node);
    }
  }

  if (following) {
    following.prev = prev;
  }
  if (prev) {
    prev.next = following;
  }
  return linked;
}
