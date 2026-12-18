import { useRef, useState } from 'react';

/**
 * Wrap an async action so a double tap can only run it once. After success it stays locked
 * (the sheet it belongs to is closing); it unlocks only if the action fails, so you can retry.
 */
export function useOnce(): [boolean, <A extends unknown[]>(fn: (...a: A) => Promise<unknown>) => (...a: A) => Promise<void>] {
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const once = <A extends unknown[]>(fn: (...a: A) => Promise<unknown>) => async (...a: A) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    try {
      await fn(...a);
    } catch (e) {
      locked.current = false;
      setBusy(false);
      throw e;
    }
  };
  return [busy, once];
}
