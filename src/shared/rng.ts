export interface RngState {
  value: number;
}

export function createRng(seed: number): RngState {
  return { value: seed >>> 0 };
}

/** Mulberry32. Advances a serializable 32-bit state and returns a value in [0, 1). */
export function nextRandom(state: RngState): number {
  state.value = (state.value + 0x6d2b79f5) >>> 0;
  let value = state.value;
  value = Math.imul(value ^ (value >>> 15), value | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
  return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
}
