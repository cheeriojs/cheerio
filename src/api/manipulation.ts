/**
 * Methods for modifying the DOM structure.
 *
 * @module cheerio/manipulation
 */

import {
  type AnyNode,
  cloneNode,
  Document,
  type Element,
  hasChildren,
  isDocument,
  isTag,
  type ParentNode,
  Text,
} from 'domhandler';
import { removeElement } from 'domutils';

import type { Cheerio } from '../cheerio.js';
import { update as updateDOM } from '../parse.js';
import { text as staticText } from '../static.js';
import type { AcceptedElems, BasicAcceptedElems } from '../types.js';
import { domEach, isCheerio, isHtml } from '../utils.js';
import { detach } from './detach.js';

/**
 * Create an array of nodes, recursing into arrays and parsing strings if
 * necessary.
 *
 * @private
 * @category Manipulation
 * @param elem - Elements to make an array of.
 * @param clone - Optionally clone nodes.
 * @returns The array of nodes.
 */
export function _makeDomArray<T extends AnyNode>(
  this: Cheerio<T>,
  elem?: BasicAcceptedElems<AnyNode> | BasicAcceptedElems<AnyNode>[],
  clone?: boolean,
): AnyNode[] {
  if (elem == null) {
    return [];
  }

  if (typeof elem === 'string') {
    return [...this._parse(elem, this.options, false, null).children];
  }

  if ('length' in elem) {
    if (elem.length === 1) {
      return this._makeDomArray(elem[0], clone);
    }

    const result: AnyNode[] = [];

    for (let i = 0; i < elem.length; i++) {
      const el = elem[i];

      if (typeof el === 'object') {
        if (el == null) {
          continue;
        }

        if (!('length' in el)) {
          result.push(clone ? cloneNode(el, true) : el);
          continue;
        }
      }

      result.push(...this._makeDomArray(el, clone));
    }

    return result;
  }

  return [clone ? cloneNode(elem, true) : elem];
}

/**
 * Drop content nodes that jQuery's `buildFragment` ignores: nodes that are
 * part of the target collection (jQuery trac-4087).
 *
 * @private
 * @param nodes - The content nodes to insert.
 * @param selection - The nodes that make up the target collection.
 * @returns The content nodes that should be inserted.
 */
function omitSelectionNodes(
  nodes: AnyNode[],
  selection: Set<AnyNode>,
): AnyNode[] {
  return nodes.filter((node) => !selection.has(node));
}

function cloneAll(nodes: AnyNode[]): AnyNode[] {
  return nodes.map((node) => cloneNode(node, true));
}

function _insert(
  concatenator: (
    dom: AnyNode[],
    children: AnyNode[],
    parent: ParentNode,
  ) => void,
  skipSelectionNodes: boolean,
) {
  return function <T extends AnyNode>(
    this: Cheerio<T>,
    ...elems:
      | [
          (
            this: AnyNode,
            i: number,
            html: string,
          ) => BasicAcceptedElems<AnyNode>,
        ]
      | BasicAcceptedElems<AnyNode>[]
  ) {
    const lastIdx = this.length - 1;
    const valueIsFunction = typeof elems[0] === 'function';
    /*
     * Callbacks are evaluated per target and may return nodes from the
     * collection, so only non-callback content is filtered here.
     */
    const selection =
      skipSelectionNodes && !valueIsFunction
        ? new Set<AnyNode>(this.toArray())
        : null;

    return domEach(this, (el, i) => {
      if (!hasChildren(el)) return;

      const domSrc =
        typeof elems[0] === 'function'
          ? elems[0].call(el, i, this._render(el.children))
          : (elems as BasicAcceptedElems<AnyNode>[]);

      let dom = this._makeDomArray(domSrc, false);
      if (skipSelectionNodes && !valueIsFunction) {
        dom = omitSelectionNodes(dom, selection ?? new Set<AnyNode>([el]));
      }
      if (i < lastIdx) {
        dom = cloneAll(dom);
      }
      concatenator(dom, el.children, el);
    });
  };
}

/**
 * A walk up from one target that several checks share. `up` maps each node the
 * walk reached to the child it came from, and `next` is the node to visit next.
 * Walks start with `up` set to `undefined`, so they all share one object shape.
 */
interface AncestorWalk {
  next: AnyNode | null;
  up: Map<ParentNode | null, AnyNode> | undefined;
}

/**
 * Check whether `node` is `target` itself or one of its ancestors.
 *
 * The walk up from `target` stops at `node`'s parent, and after as many steps
 * as `node` has descendants, so it is bounded by the smaller of the two. Checks
 * that share a `walk` continue where the last one stopped, so each step up
 * happens at most once for all of them.
 *
 * @private
 * @param node - The potential ancestor.
 * @param target - The node to start from.
 * @param walk - Ancestry already visited for this target.
 * @returns Whether `node` is `target` or one of its ancestors.
 */
function isInclusiveAncestor(
  node: AnyNode,
  target: AnyNode,
  walk?: AncestorWalk,
): boolean {
  if (!('children' in node)) return node === target;

  const nodeParent = node.parent;
  if (nodeParent === target) return false;
  /*
   * If the walk reached `nodeParent`, it came from the one child that is on
   * the path, so `node` is an ancestor only if it is that child.
   */
  const visited = walk?.up?.get(nodeParent);
  if (visited !== undefined) return visited === node;

  // Steps through `node`'s descendants in document order, once per step up.
  let descendant: AnyNode | null = node.children[0] ?? null;
  let current = walk ? walk.next : target;

  while (current !== null && current !== nodeParent) {
    if (current === node) return true;
    if (descendant === null) return false;
    descendant = nextDescendant(descendant, node);

    const next: ParentNode | null = current.parent;
    if (walk) {
      (walk.up ??= new Map()).set(next, current);
      walk.next = next;
    }
    current = next;
  }

  return false;
}

/**
 * Get the next descendant of `root` after `node`'s subtree in document order.
 *
 * @private
 * @param node - A descendant of `root` whose subtree is skipped.
 * @param root - The node whose descendants are visited.
 * @returns The next descendant after `node`, or `null` after the last one.
 */
function nextAfterSubtree(node: AnyNode, root: AnyNode): AnyNode | null {
  let current = node;
  // Children passed to domhandler's constructors have no `parent`.
  while (
    current.next === null &&
    current.parent !== root &&
    current.parent !== null
  ) {
    current = current.parent;
  }
  return current.next;
}

/**
 * Get the descendant of `root` that follows `descendant` in document order.
 *
 * @private
 * @param descendant - A descendant of `root`.
 * @param root - The node whose descendants are visited.
 * @returns The next descendant, or `null` after the last one.
 */
function nextDescendant(descendant: AnyNode, root: AnyNode): AnyNode | null {
  if ('children' in descendant && descendant.children.length > 0) {
    return descendant.children[0];
  }
  return nextAfterSubtree(descendant, root);
}

/**
 * Descendants of some nodes, counted in document order: `count` were seen, and
 * `next` is the next one, under `nodes[index - 1]`. `skip` holds `nodes` when
 * there is more than one, so `next` never rests on another content node that a
 * move between targets can detach from `nodes[index - 1]`.
 */
interface DescendantCount {
  count: number;
  index: number;
  next: AnyNode | null;
  skip: Set<AnyNode> | undefined;
}

/**
 * Count one more descendant of `nodes`, skipping other nodes of `nodes`.
 *
 * @private
 * @param nodes - The nodes whose descendants are counted.
 * @param seen - The count so far.
 * @returns Whether there was another descendant.
 */
function countDescendant(nodes: AnyNode[], seen: DescendantCount): boolean {
  const { skip } = seen;
  while (seen.next === null) {
    if (seen.index === nodes.length) return false;
    const node = nodes[seen.index++];
    let next = 'children' in node ? (node.children[0] ?? null) : null;
    if (skip) {
      while (next !== null && skip.has(next)) {
        next = nextAfterSubtree(next, node);
      }
    }
    seen.next = next;
  }
  const root = nodes[seen.index - 1];
  let next = nextDescendant(seen.next, root);
  if (skip) {
    while (next !== null && skip.has(next)) {
      next = nextAfterSubtree(next, root);
    }
  }
  seen.next = next;
  seen.count++;
  return true;
}

/**
 * Make a check whether one of `nodes` is a target or one of its ancestors.
 * Nodes without children can contain only themselves, so they are compared by
 * identity. Otherwise the first target takes the bounded walk of
 * `isInclusiveAncestor` for each node, and later targets walk up to the nearest
 * node with a known answer, so each node above them is walked once per call,
 * not once per target. If the nearest content ancestor is `k` steps above the
 * target, all `k` nodes on the path below it count toward the bound. The walk
 * counts descendants only as needed. The answers hold while each node in
 * `nodes` moves with its remaining descendants.
 *
 * @private
 * @param nodes - The nodes that may contain the targets.
 * @returns Whether one of `nodes` is `target` or one of its ancestors.
 */
function containsCheck(nodes: AnyNode[]): (target: AnyNode) => boolean {
  if (
    nodes.every((node) => !('children' in node) || node.children.length === 0)
  ) {
    return (target) => nodes.includes(target);
  }
  let isFirst = true;
  // Whether one of `nodes` is each walked node or one of its ancestors.
  let known: Map<AnyNode, boolean> | undefined;
  let seen: DescendantCount | undefined;
  return (target) => {
    if (isFirst) {
      isFirst = false;
      const walk: AncestorWalk | undefined =
        nodes.length > 1 ? { next: target, up: undefined } : undefined;
      return nodes.some((node) => isInclusiveAncestor(node, target, walk));
    }
    known ??= new Map(nodes.map((node) => [node, true]));
    seen ??= {
      count: 0,
      index: 0,
      next: null,
      skip: nodes.length > 1 ? new Set(nodes) : undefined,
    };
    const walked: AnyNode[] = [];
    let current: AnyNode | null = target;
    while (current && !known.has(current)) {
      walked.push(current);
      if (walked.length > seen.count && !countDescendant(nodes, seen)) {
        current = null;
        break;
      }
      current = current.parent;
    }
    const isInside = current !== null && known.get(current) === true;
    for (const node of walked) known.set(node, isInside);
    return isInside;
  };
}

/**
 * Modify an array in-place, removing some number of elements and adding new
 * elements directly following them.
 *
 * @private
 * @category Manipulation
 * @param array - Target array to splice.
 * @param spliceIdx - Index at which to begin changing the array.
 * @param spliceCount - Number of elements to remove from the array.
 * @param newElems - Elements to insert into the array.
 * @param parent - The parent of the node.
 * @param isChecked - Whether the caller has checked that no new element
 *   contains `parent`.
 * @returns The spliced array.
 */
function uniqueSplice(
  array: AnyNode[],
  spliceIdx: number,
  spliceCount: number,
  newElems: AnyNode[],
  parent: ParentNode,
  isChecked = false,
): AnyNode[] {
  if (!isChecked) {
    // Skip nodes that contain `parent`: detaching them would detach `parent`.
    const walk: AncestorWalk | undefined =
      newElems.length > 1 ? { next: parent, up: undefined } : undefined;
    let kept = 0;
    for (const node of newElems) {
      if (!isInclusiveAncestor(node, parent, walk)) newElems[kept++] = node;
    }
    if (kept !== newElems.length) newElems.length = kept;
  }

  // Detaching moves the index back past nodes that leave `array` before it.
  spliceIdx = detach(newElems, parent, spliceIdx);

  const prev = spliceIdx === 0 ? null : array[spliceIdx - 1];
  const next =
    spliceIdx + spliceCount >= array.length
      ? null
      : array[spliceIdx + spliceCount];

  for (let idx = 0; idx < newElems.length; ++idx) {
    const node = newElems[idx];
    node.parent = parent;
    node.prev = idx === 0 ? prev : newElems[idx - 1];
    node.next = idx === newElems.length - 1 ? next : newElems[idx + 1];
  }

  if (prev) {
    prev.next = newElems[0] ?? next;
  }
  if (next) {
    next.prev = newElems.at(-1) ?? prev;
  }
  return array.splice(spliceIdx, spliceCount, ...newElems);
}

/**
 * Insert every element in the set of matched elements to the end of the target.
 *
 * @category Manipulation
 * @example
 *
 * ```js
 * $('<li class="plum">Plum</li>').appendTo('#fruits');
 * $.html();
 * //=>  <ul id="fruits">
 * //      <li class="apple">Apple</li>
 * //      <li class="orange">Orange</li>
 * //      <li class="pear">Pear</li>
 * //      <li class="plum">Plum</li>
 * //    </ul>
 * ```
 *
 * @param target - Element to append elements to.
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/appendTo/}
 */
export function appendTo<T extends AnyNode>(
  this: Cheerio<T>,
  target: BasicAcceptedElems<AnyNode>,
): Cheerio<T> {
  const appendTarget = isCheerio<T>(target) ? target : this._make(target);

  appendNodes.call(appendTarget, this);

  return this;
}

/**
 * Insert every element in the set of matched elements to the beginning of the
 * target.
 *
 * @category Manipulation
 * @example
 *
 * ```js
 * $('<li class="plum">Plum</li>').prependTo('#fruits');
 * $.html();
 * //=>  <ul id="fruits">
 * //      <li class="plum">Plum</li>
 * //      <li class="apple">Apple</li>
 * //      <li class="orange">Orange</li>
 * //      <li class="pear">Pear</li>
 * //    </ul>
 * ```
 *
 * @param target - Element to prepend elements to.
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/prependTo/}
 */
export function prependTo<T extends AnyNode>(
  this: Cheerio<T>,
  target: BasicAcceptedElems<AnyNode>,
): Cheerio<T> {
  const prependTarget = isCheerio<T>(target) ? target : this._make(target);

  prependNodes.call(prependTarget, this);

  return this;
}

/**
 * Inserts content as the _last_ child of each of the selected elements.
 *
 * @category Manipulation
 * @example
 *
 * ```js
 * $('ul').append('<li class="plum">Plum</li>');
 * $.html();
 * //=>  <ul id="fruits">
 * //      <li class="apple">Apple</li>
 * //      <li class="orange">Orange</li>
 * //      <li class="pear">Pear</li>
 * //      <li class="plum">Plum</li>
 * //    </ul>
 * ```
 *
 * @see {@link https://api.jquery.com/append/}
 */
export const append: <T extends AnyNode>(
  this: Cheerio<T>,
  ...elems:
    | [(this: AnyNode, i: number, html: string) => BasicAcceptedElems<AnyNode>]
    | BasicAcceptedElems<AnyNode>[]
) => Cheerio<T> = _insert((dom, children, parent) => {
  uniqueSplice(children, children.length, 0, dom, parent);
}, true);

const appendNodes = _insert((dom, children, parent) => {
  uniqueSplice(children, children.length, 0, dom, parent);
}, false);

/**
 * Inserts content as the _first_ child of each of the selected elements.
 *
 * @category Manipulation
 * @example
 *
 * ```js
 * $('ul').prepend('<li class="plum">Plum</li>');
 * $.html();
 * //=>  <ul id="fruits">
 * //      <li class="plum">Plum</li>
 * //      <li class="apple">Apple</li>
 * //      <li class="orange">Orange</li>
 * //      <li class="pear">Pear</li>
 * //    </ul>
 * ```
 *
 * @see {@link https://api.jquery.com/prepend/}
 */
export const prepend: <T extends AnyNode>(
  this: Cheerio<T>,
  ...elems:
    | [(this: AnyNode, i: number, html: string) => BasicAcceptedElems<AnyNode>]
    | BasicAcceptedElems<AnyNode>[]
) => Cheerio<T> = _insert((dom, children, parent) => {
  uniqueSplice(children, 0, 0, dom, parent);
}, true);

const prependNodes = _insert((dom, children, parent) => {
  uniqueSplice(children, 0, 0, dom, parent);
}, false);

/**
 * Move nodes to the end of the innermost element of a wrapper.
 *
 * @param nodes - The nodes to move. Becomes the `children` array of `target`.
 * @param target - The innermost element; it has no child elements.
 */
function moveIntoWrapper(nodes: AnyNode[], target: ParentNode): void {
  if (target.children.length > 0) {
    // Keep text and comments, but not the content fragment of a template.
    const kept = target.children.filter((child) => !isDocument(child));
    // Put them first in the same array, so `updateDOM` finds the moved nodes in place.
    for (const node of kept) nodes.push(node);
    for (let i = nodes.length - 1; i >= kept.length; i--) {
      nodes[i] = nodes[i - kept.length];
    }
    for (let i = 0; i < kept.length; i++) nodes[i] = kept[i];
  }
  updateDOM(nodes, target);
}

function _wrap(
  insert: (
    el: AnyNode,
    elInsertLocation: ParentNode,
    wrapperDom: ParentNode[],
  ) => void,
) {
  return function <T extends AnyNode>(
    this: Cheerio<T>,
    wrapper: AcceptedElems<AnyNode>,
  ) {
    // An empty selection does not parse the selector, so it cannot throw.
    if (this.length === 0) return this;

    const lastIdx = this.length - 1;
    const lastParent = this.parents().last();
    const isSelector = typeof wrapper === 'string' && !isHtml(wrapper);
    // Removed elements use the loaded document. A document target has no fallback.
    const context: Cheerio<AnyNode> | null =
      isSelector &&
      lastParent.length === 0 &&
      this.is((_, el) => !isDocument(el))
        ? this._root
        : lastParent;
    const template = isSelector
      ? context?.find(wrapper).first().clone()
      : undefined;
    if (isSelector && !template?.length) return this;

    for (let i = 0; i < this.length; i++) {
      const el = this[i];
      if (template && lastParent.length === 0 && isDocument(el)) continue;

      const wrap =
        typeof wrapper === 'function'
          ? wrapper.call(el, i, el)
          : (template ?? wrapper);

      const [wrapperDom] = this._makeDomArray(wrap, i < lastIdx);

      if (!(wrapperDom && hasChildren(wrapperDom))) continue;
      // A wrapper that contains `el` cannot be moved next to or into it.
      if (isInclusiveAncestor(wrapperDom, el)) continue;

      let elInsertLocation = wrapperDom;

      /*
       * Find the deepest child. Only consider the first tag child of each node
       * (ignore text); stop if no children are found.
       */
      let j = 0;

      while (j < elInsertLocation.children.length) {
        const child = elInsertLocation.children[j];
        if (isTag(child)) {
          elInsertLocation = child;
          j = 0;
        } else {
          j++;
        }
      }

      insert(el, elInsertLocation, [wrapperDom]);
    }

    return this;
  };
}

/**
 * The .wrap() function can take any string or object that could be passed to
 * the $() factory function to specify a DOM structure. This structure may be
 * nested several levels deep, but should contain only one inmost element. A
 * copy of this structure will be wrapped around each of the elements in the set
 * of matched elements. This method returns the original set of elements for
 * chaining purposes.
 *
 * @category Manipulation
 * @example
 *
 * ```js
 * const healthy = $('<div class="healthy"></div>');
 * $('.apple, .pear').wrap(healthy);
 * $('#fruits').prop('outerHTML');
 * //=> <ul id="fruits">
 * //     <div class="healthy"><li class="apple">Apple</li></div>
 * //     <li class="orange">Orange</li>
 * //     <div class="healthy"><li class="pear">Pear</li></div>
 * //   </ul>
 * ```
 *
 * @param wrapper - The DOM structure to wrap around each element in the
 *   selection.
 * @see {@link https://api.jquery.com/wrap/}
 */
export const wrap: <T extends AnyNode>(
  this: Cheerio<T>,
  wrapper: AcceptedElems<AnyNode>,
) => Cheerio<T> = _wrap((el, elInsertLocation, wrapperDom) => {
  if (isDocument(el)) return;

  const { parent } = el;
  const index = parent ? parent.children.indexOf(el) : 0;

  moveIntoWrapper([el], elInsertLocation);
  if (parent) {
    /*
     * The previous operation removed the current element from `parent.children`,
     * so the wrapper can be inserted without removing any additional elements.
     */
    // `_wrap` checked the wrapper before `el` moved into it.
    uniqueSplice(parent.children, index, 0, wrapperDom, parent, true);
  } else {
    removeElement(wrapperDom[0]);
  }
});

/**
 * The .wrapInner() function can take any string or object that could be passed
 * to the $() factory function to specify a DOM structure. This structure may be
 * nested several levels deep, but should contain only one inmost element. The
 * structure will be wrapped around the content of each of the elements in the
 * set of matched elements.
 *
 * @category Manipulation
 * @example
 *
 * ```js
 * const healthy = $('<div class="healthy"></div>');
 * $('.apple, .pear').wrapInner(healthy);
 * $('#fruits').prop('outerHTML');
 * //=> <ul id="fruits">
 * //     <li class="apple"><div class="healthy">Apple</div></li>
 * //     <li class="orange">Orange</li>
 * //     <li class="pear"><div class="healthy">Pear</div></li>
 * //   </ul>
 * ```
 *
 * @param wrapper - The DOM structure to wrap around the content of each element
 *   in the selection.
 * @returns The instance itself, for chaining.
 * @see {@link https://api.jquery.com/wrapInner/}
 */
export const wrapInner: <T extends AnyNode>(
  this: Cheerio<T>,
  wrapper: AcceptedElems<AnyNode>,
) => Cheerio<T> = _wrap((el, elInsertLocation, wrapperDom) => {
  if (!hasChildren(el)) return;
  moveIntoWrapper(el.children, elInsertLocation);
  updateDOM(wrapperDom, el);
});

/**
 * The .unwrap() function, removes the parents of the set of matched elements
 * from the DOM, leaving the matched elements in their place.
 *
 * @category Manipulation
 * @example <caption>without selector</caption>
 *
 * ```js
 * const $ = cheerio.load(
 *   '<div id=test>\n  <div><p>Hello</p></div>\n  <div><p>World</p></div>\n</div>',
 * );
 * $('#test p').unwrap();
 *
 * //=> <div id=test>
 * //     <p>Hello</p>
 * //     <p>World</p>
 * //   </div>
 * ```
 *
 * @example <caption>with selector</caption>
 *
 * ```js
 * const $ = cheerio.load(
 *   '<div id=test>\n  <p>Hello</p>\n  <b><p>World</p></b>\n</div>',
 * );
 * $('#test p').unwrap('b');
 *
 * //=> <div id=test>
 * //     <p>Hello</p>
 * //     <p>World</p>
 * //   </div>
 * ```
 *
 * @param selector - A selector to check the parent element against. If an
 *   element's parent does not match the selector, the element won't be
 *   unwrapped.
 * @returns The instance itself, for chaining.
 * @see {@link https://api.jquery.com/unwrap/}
 */
export function unwrap<T extends AnyNode>(
  this: Cheerio<T>,
  selector?: string,
): Cheerio<T> {
  this.parent(selector)
    .not('body')
    .each((_, el) => {
      this._make(el).replaceWith(el.children);
    });
  return this;
}

/**
 * The .wrapAll() function can take any string or object that could be passed to
 * the $() function to specify a DOM structure. This structure may be nested
 * several levels deep, but should contain only one inmost element. The
 * structure will be wrapped around all of the elements in the set of matched
 * elements, as a single group.
 *
 * @category Manipulation
 * @example <caption>With markup passed to `wrapAll`</caption>
 *
 * ```js
 * const $ = cheerio.load(
 *   '<div class="container"><div class="inner">First</div><div class="inner">Second</div></div>',
 * );
 * $('.inner').wrapAll("<div class='new'></div>");
 *
 * //=> <div class="container">
 * //     <div class='new'>
 * //       <div class="inner">First</div>
 * //       <div class="inner">Second</div>
 * //     </div>
 * //   </div>
 * ```
 *
 * @example <caption>With an existing cheerio instance</caption>
 *
 * ```js
 * const $ = cheerio.load(
 *   '<span>Span 1</span><strong>Strong</strong><span>Span 2</span>',
 * );
 * const wrap = $('<div><p><em><b></b></em></p></div>');
 * $('span').wrapAll(wrap);
 *
 * //=> <div>
 * //     <p>
 * //       <em>
 * //         <b>
 * //           <span>Span 1</span>
 * //           <span>Span 2</span>
 * //         </b>
 * //       </em>
 * //     </p>
 * //   </div>
 * //   <strong>Strong</strong>
 * ```
 *
 * @param wrapper - The DOM structure to wrap around all matched elements in the
 *   selection.
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/wrapAll/}
 */
export function wrapAll<T extends AnyNode>(
  this: Cheerio<T>,
  wrapper: AcceptedElems<T>,
): Cheerio<T> {
  const el = this[0];
  if (el) {
    const wrapped =
      typeof wrapper === 'function' ? wrapper.call(el, 0, el) : wrapper;
    // A document is not wrapped, but a wrapper function is still called.
    if (isDocument(el)) return this;
    let wrap: Cheerio<AnyNode> = this._make(wrapped);

    wrap = el.parent ? wrap.insertBefore(el) : wrap.remove();

    // If html is given as wrapper, wrap may contain text elements
    let elInsertLocation: Element | undefined;

    for (let i = 0; i < wrap.length; i++) {
      if (isTag(wrap[i])) {
        elInsertLocation = wrap[i] as Element;
      }
    }

    let j = 0;

    /*
     * Find the deepest child. Only consider the first tag child of each node
     * (ignore text); stop if no children are found.
     */
    while (elInsertLocation && j < elInsertLocation.children.length) {
      const child = elInsertLocation.children[j];
      if (isTag(child)) {
        elInsertLocation = child;
        j = 0;
      } else {
        j++;
      }
    }

    if (elInsertLocation) this._make(elInsertLocation).append(this);
  }
  return this;
}

/**
 * Insert content next to each element in the set of matched elements.
 *
 * @category Manipulation
 * @example
 *
 * ```js
 * $('.apple').after('<li class="plum">Plum</li>');
 * $.html();
 * //=>  <ul id="fruits">
 * //      <li class="apple">Apple</li>
 * //      <li class="plum">Plum</li>
 * //      <li class="orange">Orange</li>
 * //      <li class="pear">Pear</li>
 * //    </ul>
 * ```
 *
 * @param elems - HTML string, DOM element, array of DOM elements or Cheerio to
 *   insert after each element in the set of matched elements.
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/after/}
 */
export function after<T extends AnyNode>(
  this: Cheerio<T>,
  ...elems:
    | [(this: AnyNode, i: number, html: string) => BasicAcceptedElems<AnyNode>]
    | BasicAcceptedElems<AnyNode>[]
): Cheerio<T> {
  const lastIdx = this.length - 1;

  return domEach(this, (el, i) => {
    if (!el.parent) {
      return;
    }

    const siblings: AnyNode[] = el.parent.children;
    const index = siblings.indexOf(el);

    // If not found, move on
    /* istanbul ignore next */
    if (index === -1) return;

    const valueIsFunction = typeof elems[0] === 'function';
    const domSrc =
      typeof elems[0] === 'function'
        ? // TODO(next major): pass `undefined` for nodes without children, as jQuery does.
          elems[0].call(el, i, hasChildren(el) ? this._render(el.children) : '')
        : (elems as BasicAcceptedElems<AnyNode>[]);

    let dom = this._makeDomArray(domSrc, false);
    if (!valueIsFunction) {
      dom = omitSelectionNodes(dom, new Set<AnyNode>(this.toArray()));
    }
    if (i < lastIdx) {
      dom = cloneAll(dom);
    }

    // Add element after `this` element
    uniqueSplice(siblings, index + 1, 0, dom, el.parent);
  });
}

/**
 * Insert every element in the set of matched elements after the target.
 *
 * @category Manipulation
 * @example
 *
 * ```js
 * $('<li class="plum">Plum</li>').insertAfter('.apple');
 * $.html();
 * //=>  <ul id="fruits">
 * //      <li class="apple">Apple</li>
 * //      <li class="plum">Plum</li>
 * //      <li class="orange">Orange</li>
 * //      <li class="pear">Pear</li>
 * //    </ul>
 * ```
 *
 * @param target - Element to insert elements after.
 * @returns The set of newly inserted elements.
 * @see {@link https://api.jquery.com/insertAfter/}
 */
export function insertAfter<T extends AnyNode>(
  this: Cheerio<T>,
  target: BasicAcceptedElems<AnyNode>,
): Cheerio<T> {
  if (typeof target === 'string') {
    target = this._make<AnyNode>(target);
  }

  // Skip targets inside the selection: they would be removed with it.
  const contains = containsCheck(this.toArray());
  const targets = this._makeDomArray(target).filter((el) => !contains(el));
  if (targets.length === 0) return this._make([]);

  this.remove();

  const clones: T[] = [];

  for (const el of targets) {
    const clonedSelf = this.clone().toArray();
    const { parent } = el;
    if (!parent) {
      continue;
    }

    const siblings: AnyNode[] = parent.children;
    const index = siblings.indexOf(el);

    // If not found, move on
    /* istanbul ignore next */
    if (index === -1) continue;

    /*
     * Add cloned `this` element(s) after target element. Fresh clones cannot
     * contain `parent`.
     */
    uniqueSplice(siblings, index + 1, 0, clonedSelf, parent, true);
    clones.push(...clonedSelf);
  }

  return this._make(clones);
}

/**
 * Insert content previous to each element in the set of matched elements.
 *
 * @category Manipulation
 * @example
 *
 * ```js
 * $('.apple').before('<li class="plum">Plum</li>');
 * $.html();
 * //=>  <ul id="fruits">
 * //      <li class="plum">Plum</li>
 * //      <li class="apple">Apple</li>
 * //      <li class="orange">Orange</li>
 * //      <li class="pear">Pear</li>
 * //    </ul>
 * ```
 *
 * @param elems - HTML string, DOM element, array of DOM elements or Cheerio to
 *   insert before each element in the set of matched elements.
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/before/}
 */
export function before<T extends AnyNode>(
  this: Cheerio<T>,
  ...elems:
    | [(this: AnyNode, i: number, html: string) => BasicAcceptedElems<AnyNode>]
    | BasicAcceptedElems<AnyNode>[]
): Cheerio<T> {
  const lastIdx = this.length - 1;

  return domEach(this, (el, i) => {
    if (!el.parent) {
      return;
    }

    const siblings: AnyNode[] = el.parent.children;
    const index = siblings.indexOf(el);

    // If not found, move on
    /* istanbul ignore next */
    if (index === -1) return;

    const valueIsFunction = typeof elems[0] === 'function';
    const domSrc =
      typeof elems[0] === 'function'
        ? // TODO(next major): pass `undefined` for nodes without children, as jQuery does.
          elems[0].call(el, i, hasChildren(el) ? this._render(el.children) : '')
        : (elems as BasicAcceptedElems<AnyNode>[]);

    let dom = this._makeDomArray(domSrc, false);
    if (!valueIsFunction) {
      dom = omitSelectionNodes(dom, new Set<AnyNode>(this.toArray()));
    }
    if (i < lastIdx) {
      dom = cloneAll(dom);
    }

    // Add element before `el` element
    uniqueSplice(siblings, index, 0, dom, el.parent);
  });
}

/**
 * Insert every element in the set of matched elements before the target.
 *
 * @category Manipulation
 * @example
 *
 * ```js
 * $('<li class="plum">Plum</li>').insertBefore('.apple');
 * $.html();
 * //=>  <ul id="fruits">
 * //      <li class="plum">Plum</li>
 * //      <li class="apple">Apple</li>
 * //      <li class="orange">Orange</li>
 * //      <li class="pear">Pear</li>
 * //    </ul>
 * ```
 *
 * @param target - Element to insert elements before.
 * @returns The set of newly inserted elements.
 * @see {@link https://api.jquery.com/insertBefore/}
 */
export function insertBefore<T extends AnyNode>(
  this: Cheerio<T>,
  target: BasicAcceptedElems<AnyNode>,
): Cheerio<T> {
  // Skip targets inside the selection: they would be removed with it.
  const contains = containsCheck(this.toArray());
  const targetArr = this._make<AnyNode>(target).filter(
    (_, el) => !contains(el),
  );
  if (targetArr.length === 0) return this._make([]);

  this.remove();

  const clones: T[] = [];

  domEach(targetArr, (el) => {
    const clonedSelf = this.clone().toArray();
    const { parent } = el;
    if (!parent) {
      return;
    }

    const siblings: AnyNode[] = parent.children;
    const index = siblings.indexOf(el);

    // If not found, move on
    /* istanbul ignore next */
    if (index === -1) return;

    /*
     * Add cloned `this` element(s) after target element. Fresh clones cannot
     * contain `parent`.
     */
    uniqueSplice(siblings, index, 0, clonedSelf, parent, true);
    clones.push(...clonedSelf);
  });

  return this._make(clones);
}

/**
 * Removes the set of matched elements from the DOM and all their children.
 * `selector` filters the set of matched elements to be removed.
 *
 * @category Manipulation
 * @example
 *
 * ```js
 * $('.pear').remove();
 * $.html();
 * //=>  <ul id="fruits">
 * //      <li class="apple">Apple</li>
 * //      <li class="orange">Orange</li>
 * //    </ul>
 * ```
 *
 * @param selector - Optional selector for elements to remove.
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/remove/}
 */
export function remove<T extends AnyNode>(
  this: Cheerio<T>,
  selector?: string,
): Cheerio<T> {
  // Filter if we have selector
  const elems = selector ? this.filter(selector) : this;

  detach(elems);

  return this;
}

/**
 * Replaces matched elements with `content`.
 *
 * @category Manipulation
 * @example
 *
 * ```js
 * const plum = $('<li class="plum">Plum</li>');
 * $('.pear').replaceWith(plum);
 * $.html();
 * //=> <ul id="fruits">
 * //     <li class="apple">Apple</li>
 * //     <li class="orange">Orange</li>
 * //     <li class="plum">Plum</li>
 * //   </ul>
 * ```
 *
 * @param content - Replacement for matched elements.
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/replaceWith/}
 */
export function replaceWith<T extends AnyNode>(
  this: Cheerio<T>,
  content: AcceptedElems<AnyNode>,
): Cheerio<T> {
  /*
   * Content that stays the same nodes keeps its check across targets. A
   * callback can move nodes between calls, so each of its results gets a new
   * check.
   */
  const isCallback = typeof content === 'function';
  let last: AnyNode[] = [];
  let contains = containsCheck(last);
  return domEach(this, (el, i) => {
    if (isCallback && !el.parent) return;
    const cont = isCallback ? content.call(el, i, el) : content;
    const { parent } = el;
    if (!parent) return;
    const siblings = parent.children;
    const dom = this._makeDomArray(cont);

    if (
      isCallback ||
      dom.length !== last.length ||
      dom.some((node, j) => node !== last[j])
    ) {
      last = dom;
      contains = containsCheck(dom);
    }
    // Skip content that contains `el`: detaching it would detach `el`.
    if (contains(el)) return;

    /*
     * In the case that `dom` contains nodes that already exist in other
     * structures, ensure those nodes are properly removed.
     */
    updateDOM(dom, null);

    const index = siblings.indexOf(el);

    // Completely remove old element
    uniqueSplice(siblings, index, 1, dom, parent, true);

    if (!dom.includes(el)) {
      el.parent = el.prev = el.next = null;
    }
  });
}

/**
 * Removes all children from each item in the selection. Items that cannot have
 * children, such as text and comment nodes, are left as is.
 *
 * @category Manipulation
 * @example
 *
 * ```js
 * $('ul').empty();
 * $.html();
 * //=>  <ul id="fruits"></ul>
 * ```
 *
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/empty/}
 */
export function empty<T extends AnyNode>(this: Cheerio<T>): Cheerio<T> {
  return domEach(this, (el) => {
    if (!hasChildren(el)) return;
    for (const child of el.children) {
      child.next = child.prev = child.parent = null;
    }

    el.children.length = 0;
  });
}

/**
 * Gets an HTML content string from the first selected element.
 *
 * @category Manipulation
 * @example
 *
 * ```js
 * $('.orange').html();
 * //=> Orange
 *
 * $('#fruits').html('<li class="mango">Mango</li>').html();
 * //=> <li class="mango">Mango</li>
 * ```
 *
 * @returns The HTML content string.
 * @see {@link https://api.jquery.com/html/}
 */
export function html<T extends AnyNode>(this: Cheerio<T>): string | null;
/**
 * Replaces each selected element's content with the specified content.
 *
 * @category Manipulation
 * @example
 *
 * ```js
 * $('.orange').html('<li class="mango">Mango</li>').html();
 * //=> <li class="mango">Mango</li>
 * ```
 *
 * @param str - The content to replace selection's contents with, or a
 * function returning the new HTML content for each element, called with the
 * element's index and its current HTML content. Returning `null` empties the
 * element; returning `undefined` leaves it unchanged.
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/html/}
 */
export function html<T extends AnyNode>(
  this: Cheerio<T>,
  str:
    | string
    | Cheerio<T>
    | ((
        this: AnyNode,
        i: number,
        oldHtml: string | null,
      ) => string | null | undefined),
): Cheerio<T>;
export function html<T extends AnyNode>(
  this: Cheerio<T>,
  str?:
    | string
    | Cheerio<AnyNode>
    | ((
        this: AnyNode,
        i: number,
        oldHtml: string | null,
      ) => string | null | undefined),
): Cheerio<T> | string | null {
  if (str === undefined) {
    const el = this[0];
    if (!(el && hasChildren(el))) return null;
    return this._render(el.children);
  }
  if (typeof str === 'function') {
    return domEach(this, (el, i) => {
      const value = str.call(el, i, this._make(el).html());
      if (value !== undefined) {
        // The setter skips nodes without children, such as text nodes.
        this._make(el).html(value ?? '');
      }
    });
  }

  const isCheerioContent = isCheerio(str);
  let lastIdx = this.length - 1;
  if (isCheerioContent) {
    while (lastIdx > 0 && !hasChildren(this[lastIdx])) lastIdx--;
  }
  // Only Cheerio content can contain a target; strings are parsed per target.
  const contains = isCheerioContent ? containsCheck(str.toArray()) : null;
  /*
   * Each copy is made from the previous one, which no write in this call
   * changes, so every copy matches the content as supplied.
   */
  let copySource: BasicAcceptedElems<AnyNode> = str;

  return domEach(this, (el, i) => {
    if (!hasChildren(el)) return;
    /*
     * Earlier targets receive copies, which cannot contain `el`. Skip the last
     * target if the original content contains it: it cannot be moved into `el`.
     */
    if (i === lastIdx && contains?.(el)) return;

    // Keep the original nodes for the last target that can hold children.
    const content = isCheerioContent
      ? i < lastIdx
        ? (copySource = this._makeDomArray(copySource, true))
        : str.toArray()
      : this._parse(`${str}`, this.options, false, el).children;

    // Unlink the old children only now: a copy that throws leaves `el` intact.
    for (const child of el.children) {
      child.next = child.prev = child.parent = null;
    }

    updateDOM(content, el);
  });
}

/**
 * Turns the collection to a string. Alias for `.html()`.
 *
 * @category Manipulation
 * @returns The rendered document.
 */
export function toString<T extends AnyNode>(this: Cheerio<T>): string {
  return this._render(this);
}

/**
 * Get the combined text contents of each element in the set of matched
 * elements, including their descendants.
 *
 * Like `textContent`, this adds nothing between elements: `<p>a</p><p>b</p>`
 * gives `ab`. The browser's `HTMLElement.innerText` would add line breaks.
 *
 * @category Manipulation
 * @example
 *
 * ```js
 * $('.orange').text();
 * //=> Orange
 *
 * $('li').text();
 * //=> AppleOrangePear
 * ```
 *
 * @returns The text contents of the collection.
 * @see {@link https://api.jquery.com/text/}
 */
export function text<T extends AnyNode>(this: Cheerio<T>): string;
/**
 * Set the content of each element in the set of matched elements to the
 * specified text.
 *
 * @category Manipulation
 * @example
 *
 * ```js
 * $('.orange').text('Tangerine').prop('outerHTML');
 * //=> <li class="orange">Tangerine</li>
 * ```
 *
 * @param str - The text to set as the content of each matched element.
 * @returns The instance itself.
 * @see {@link https://api.jquery.com/text/}
 */
export function text<T extends AnyNode>(
  this: Cheerio<T>,
  str: string | ((this: AnyNode, i: number, text: string) => string),
): Cheerio<T>;
export function text<T extends AnyNode>(
  this: Cheerio<T>,
  str?: string | ((this: AnyNode, i: number, text: string) => string),
): Cheerio<T> | string {
  // If `str` is undefined, act as a "getter"
  if (str === undefined) {
    return staticText(this);
  }
  if (typeof str === 'function') {
    // Function support
    return domEach(this, (el, i) =>
      this._make(el).text(str.call(el, i, staticText([el]))),
    );
  }

  // Append text node to each selected elements
  return domEach(this, (el) => {
    if (!hasChildren(el)) return;
    for (const child of el.children) {
      child.next = child.prev = child.parent = null;
    }

    const textNode = new Text(`${str}`);

    updateDOM(textNode, el);
  });
}

/**
 * Clone the cheerio object.
 *
 * @category Manipulation
 * @example
 *
 * ```js
 * const moreFruit = $('#fruits').clone();
 * ```
 *
 * @returns The cloned object.
 * @see {@link https://api.jquery.com/clone/}
 */
export function clone<T extends AnyNode>(this: Cheerio<T>): Cheerio<T> {
  const clone = Array.prototype.map.call(
    this.get(),
    (el) => cloneNode(el, true) as T,
  ) as T[];

  // Add a root node around the cloned nodes
  const root = new Document(clone);
  updateDOM(clone, root);

  return this._make(clone);
}
