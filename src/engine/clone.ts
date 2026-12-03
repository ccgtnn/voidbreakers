import type { MatchState } from './state';

/** MatchState is a graph of plain records/arrays/primitives, including stored effect ASTs.
 * Includes optional player mana fields and nested keyword duration/source records and aura status entries.
 * Preserve shared references and optional undefined fields, with no shared mutable data.
 */
export function cloneState(state: MatchState): MatchState {
  const seen = new Map<object, object>();
  const copy = (value: unknown): unknown => {
    if (value === null || typeof value !== 'object') return value;
    const previous = seen.get(value);
    if (previous) return previous;
    if (Array.isArray(value)) {
      const result: unknown[] = [];
      seen.set(value, result);
      for (const entry of value) result.push(copy(entry));
      return result;
    }
    const result: Record<string, unknown> = {};
    seen.set(value, result);
    for (const key of Object.keys(value)) {
      const entry = copy((value as Record<string, unknown>)[key]);
      if (key === '__proto__') Object.defineProperty(result, key,
        { value: entry, enumerable: true, writable: true, configurable: true });
      else result[key] = entry;
    }
    return result;
  };
  return copy(state) as MatchState;
}
