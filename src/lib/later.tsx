import { lazy, useState, type ComponentType, type ElementType } from "react";

/** Code that isn't in the first download. Call `load` early to have it ready. */
export function later<M>(get: () => Promise<M>) {
  let ready: M | undefined;
  let pending: Promise<M> | undefined;
  const load = () =>
    ready
      ? Promise.resolve(ready)
      : (pending ??= get()
          .then((m) => (ready = m))
          .catch((e: unknown) => {
            pending = undefined;
            throw e;
          }));
  /** Like React's `lazy`, but shows at once when the code is here. `lazy` flashes its skeleton even then. */
  const view = <P extends object>(pick: (m: M) => ComponentType<P>) => {
    const Lazy = lazy(async () => ({ default: pick(await load()) }));
    return function Later(props: P) {
      const [View] = useState<ElementType>(() => (ready ? pick(ready) : Lazy));
      return <View {...props} />;
    };
  };
  return { load, view };
}

/** Tries a few times, for a phone with a weak signal. */
export async function fetchJson<T>(url: string, tries = 3): Promise<T> {
  for (let left = tries; ; left--) {
    let status = 0;
    try {
      const r = await fetch(url);
      status = r.status;
      if (!r.ok) throw new Error(`${r.status}`);
      return (await r.json()) as T;
    } catch (e) {
      if (!left || (status >= 400 && status < 500)) throw e;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}
