import { type AnyNode, Document, type ParentNode } from 'domhandler';

/**
 * Remove nodes from their parents and unlink them from their siblings. The time
 * it takes grows with the number of nodes and of children in the parents they
 * leave. A parent whose children array is `nodes` itself keeps them.
 *
 * @param nodes - Nodes to detach.
 * @param parent - Parent that the nodes will be inserted into.
 * @param index - Insertion index in `parent`'s children.
 * @returns The insertion index once the nodes have left `parent`.
 */
// oxlint-disable-next-line max-statements -- One pass over the nodes and a cleanup that share their counters.
export function detach(
  nodes: ArrayLike<AnyNode>,
  parent?: ParentNode,
  index = 0,
): number {
  // Nodes leave one at a time. A removal is slow if it searches or shifts more
  // than 512 children. After 32 slow ones from a parent, its other nodes get
  // `marker` as their parent, and the parent drops them in one pass. The pass
  // can take as long as many slow removals, so it doesn't pay off for fewer
  // nodes.
  let marker: Document | undefined;
  // Number of slow removals from each parent.
  let parents: Map<ParentNode, number> | undefined;
  // Backwards, as a removal finds nodes at the end of their parent first.
  for (let i = nodes.length - 1; i >= 0; i--) {
    const node = nodes[i];
    const old = node.parent;
    if (old === marker || old?.children === nodes) continue;
    if (node.prev) node.prev.next = node.next;
    if (node.next) node.next.prev = node.prev;
    node.prev = node.next = node.parent = null;
    if (!old) continue;

    const slow = parents?.get(old) ?? 0;
    if (slow === 32) {
      node.parent = marker ??= new Document([]);
      continue;
    }
    const { children } = old;
    // Nodes are often moved from the start of their parent, one call for each.
    // The last two are checked first, as whitespace often follows the last one.
    const fromStart = parent && !children.includes(node, -2);
    const at = fromStart ? children.indexOf(node) : children.lastIndexOf(node);
    if (children.length - (fromStart ? 0 : at) > 512) {
      (parents ??= new Map()).set(old, slow + 1);
    }
    if (at === -1) continue;
    children.splice(at, 1);
    // A node that leaves from before `index` moves it back by one.
    if (old === parent && at < index) index--;
  }
  if (!parents || !marker) return index;

  for (const [old, slow] of parents) {
    if (slow < 32) continue;
    const { children } = old;
    let kept = 0;
    for (const child of children) {
      if (child.parent !== marker) children[kept++] = child;
      else if (old === parent && kept < index) index--;
    }
    children.length = kept;
  }
  // Clear the marker, also from nodes that their parent did not list.
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].parent === marker) nodes[i].parent = null;
  }
  return index;
}
