/** Einfacher In-Memory-Cache mit TTL. Werte werden unverändert zurückgegeben (inkl. fetchedAt). */
export class TtlCache<T> {
  private store = new Map<string, { value: T; expires: number }>();
  constructor(private ttlMs: number, private now: () => number = Date.now, private maxEntries = 500) {}

  get(key: string): T | undefined {
    const e = this.store.get(key);
    if (!e) return undefined;
    if (e.expires <= this.now()) {
      this.store.delete(key);
      return undefined;
    }
    return e.value;
  }

  set(key: string, value: T) {
    if (this.store.size >= this.maxEntries) {
      const first = this.store.keys().next().value;
      if (first !== undefined) this.store.delete(first);
    }
    this.store.set(key, { value, expires: this.now() + this.ttlMs });
  }

  clear() {
    this.store.clear();
  }
}

/** Alter eines Abrufs in Minuten und ob er als veraltet gilt. */
export function ageInfo(fetchedAt: string | null, now: Date, staleAfterMin: number): { minutes: number | null; stale: boolean } {
  if (!fetchedAt) return { minutes: null, stale: true };
  const minutes = Math.floor((now.getTime() - new Date(fetchedAt).getTime()) / 60000);
  return { minutes, stale: minutes >= staleAfterMin };
}
