/**
 * One thing per key, made once and shared by everyone who holds it.
 *
 * The New shelf (2026-12-22) shows second copies of the newest books: the same
 * cover on two shelves. Each copy asking for its own cover would fetch and
 * decode the file twice and upload two identical textures. Through this, the
 * copies hold one: the first to ask starts the load (at its priority), the
 * others wait on the same promise, and the last to let go aborts a load still
 * under way or disposes what it made. Kept free of three.js so it can be tested
 * on its own (`share.test.ts`).
 */
export interface Held<T> {
  value: Promise<T>;
  /** Let go. Safe to call more than once. */
  release: () => void;
}

interface Entry<T> {
  value: Promise<T>;
  users: number;
  abort: AbortController;
  made: T | null;
}

export function shareByKey<T>(
  load: (key: string, signal: AbortSignal, priority: number) => Promise<T>,
  dispose: (value: T) => void,
): (key: string, priority: number) => Held<T> {
  const entries = new Map<string, Entry<T>>();

  return (key, priority) => {
    let entry = entries.get(key);
    if (!entry) {
      const abort = new AbortController();
      const made: Entry<T> = { value: load(key, abort.signal, priority), users: 0, abort, made: null };
      made.value.then(
        (value) => {
          // Everyone let go while it loaded: nobody will ever dispose it but us.
          if (made.users === 0) dispose(value);
          else made.made = value;
        },
        () => {},
      );
      entries.set(key, made);
      entry = made;
    }
    const held = entry;
    held.users++;
    let released = false;
    return {
      value: held.value,
      release: () => {
        if (released) return;
        released = true;
        held.users--;
        if (held.users > 0) return;
        if (entries.get(key) === held) entries.delete(key);
        held.abort.abort();
        if (held.made !== null) dispose(held.made);
        held.made = null;
      },
    };
  };
}
