// Browser translation and some extensions move React's text nodes into their own <font> wrappers. React's next
// removeChild or insertBefore then throws and the whole page goes blank (facebook/react#11538).
let installed = false;

/** The translator's wrapper around `child` that sits directly in `parent`. */
function wrapperOf(parent: Node, child: Node): Element | null {
  let w = child.nodeType === Node.TEXT_NODE ? child.parentElement : null;
  while (w?.tagName === "FONT") {
    if (w.parentNode === parent) return w;
    w = w.parentElement;
  }
  return null;
}
export function installForeignDomGuard() {
  if (installed) return;
  installed = true;
  const { removeChild, insertBefore } = Node.prototype;

  Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
    const parent = child.parentNode;
    if (parent === this) return removeChild.call(this, child) as T;
    if (parent && wrapperOf(this, child)) return removeChild.call(parent, child) as T;
    return child;
  };
  Node.prototype.insertBefore = function <T extends Node>(this: Node, node: T, child: Node | null): T {
    if (!child || child.parentNode === this) return insertBefore.call(this, node, child) as T;
    // Next to the wrapper when there is one. Otherwise the text was replaced, so the end is the best place left.
    return insertBefore.call(this, node, wrapperOf(this, child)) as T;
  };
}
