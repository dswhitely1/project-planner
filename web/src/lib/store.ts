import { useSyncExternalStore } from 'react';

/** Minimal external store with a React hook. Methods don't use `this`, so they're safe to destructure. */
export function createStore<T>(initial: T) {
  let state = initial;
  const listeners = new Set<() => void>();
  const get = () => state;
  const set = (next: T | ((prev: T) => T)) => {
    state = typeof next === 'function' ? (next as (p: T) => T)(state) : next;
    listeners.forEach((l) => l());
  };
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  };
  const use = <S>(selector: (s: T) => S): S =>
    useSyncExternalStore(subscribe, () => selector(state));
  return { get, set, subscribe, use };
}
