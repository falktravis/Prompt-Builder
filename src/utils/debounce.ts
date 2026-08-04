// src/utils/debounce.ts

/**
 * Any function these helpers can wrap. `unknown[]` rather than `any[]` so the
 * argument types still flow through `Parameters<F>` at each call site.
 */
type AnyFunction = (...args: never[]) => unknown;

export function debounce<F extends AnyFunction>(func: F, waitFor: number) {
  let timeout: ReturnType<typeof setTimeout> | null = null;

  const debounced = (...args: Parameters<F>) => {
    if (timeout !== null) {
      clearTimeout(timeout);
      timeout = null;
    }
    timeout = setTimeout(() => func(...args), waitFor);
  };

  debounced.flush = () => {
    if (timeout !== null) {
      clearTimeout(timeout);
      timeout = null;
    }
  };

  return debounced as ((...args: Parameters<F>) => void) & { flush: () => void };
}

/**
 * Like debounce, but keeps one independent timer per key.
 *
 * A single shared timer loses work when the same debounced function is called
 * for two different subjects inside the window: the second call cancels the
 * first, and the first subject's save never happens. Keying the timer means
 * editing prompt A then prompt B within a second persists both.
 *
 * @param func - The function to debounce
 * @param waitFor - Quiet period in ms before a key's call runs
 * @param keyOf - Derives the timer key from the call arguments
 */
export function debounceByKey<F extends AnyFunction>(
  func: F,
  waitFor: number,
  keyOf: (...args: Parameters<F>) => string
) {
  const timeouts = new Map<string, ReturnType<typeof setTimeout>>();
  const pending = new Map<string, Parameters<F>>();

  const run = (key: string) => {
    const args = pending.get(key);
    timeouts.delete(key);
    pending.delete(key);
    if (args) func(...args);
  };

  const debounced = (...args: Parameters<F>) => {
    const key = keyOf(...args);
    const existing = timeouts.get(key);
    if (existing !== undefined) clearTimeout(existing);
    // Keep the latest arguments only - the newest state supersedes the rest
    pending.set(key, args);
    timeouts.set(key, setTimeout(() => run(key), waitFor));
  };

  /** Runs every pending call immediately (e.g. on page unload) */
  debounced.flush = () => {
    Array.from(timeouts.keys()).forEach(key => {
      const timeout = timeouts.get(key);
      if (timeout !== undefined) clearTimeout(timeout);
      run(key);
    });
  };

  return debounced as ((...args: Parameters<F>) => void) & { flush: () => void };
}
