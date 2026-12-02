import type { MatchState } from '../state';
import type { CardCatalog } from '../entities/types';
import { refreshAuras } from './index';

/** Write overlay for aura/stat recalculation: no state cloning or writes to the input.
 * Only visited objects receive proxies; unchanged data stays shared. The normal aura
 * implementation supplies all rules, including whileSourceAlive cleanup.
 */
export function actionView(state: MatchState, catalog: CardCatalog): MatchState {
  const proxies = new WeakMap<object, object>();
  const wrap = <T extends object>(value: T): T => {
    const cached = proxies.get(value);
    if (cached) return cached as T;
    const writes = new Map<string | symbol, unknown>();
    // Empty targets also support deeply frozen input without Proxy invariant violations.
    const proxy = new Proxy((Array.isArray(value) ? [] : {}) as T, {
      get(_target, key, receiver) {
        const item = writes.has(key) ? writes.get(key) : Reflect.get(value, key, receiver);
        return item !== null && typeof item === 'object' ? wrap(item) : item;
      },
      set(_target, key, item) { writes.set(key, item); return true; },
      has(_target, key) { return writes.has(key) || Reflect.has(value, key); },
      ownKeys() { return [...new Set([...Reflect.ownKeys(value), ...writes.keys()])]; },
      getOwnPropertyDescriptor(_target, key) {
        const original = Reflect.getOwnPropertyDescriptor(value, key);
        if (!original && !writes.has(key)) return;
        return { value: writes.has(key) ? writes.get(key) : Reflect.get(value, key), writable: true,
          enumerable: original?.enumerable ?? true, configurable: !(Array.isArray(value) && key === 'length') };
      },
    });
    proxies.set(value, proxy);
    return proxy;
  };
  const view = wrap(state);
  refreshAuras(view, catalog);
  return view;
}
