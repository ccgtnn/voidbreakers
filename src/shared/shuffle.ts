import { nextRandom } from './rng';
import type { RngState } from './rng';

/** Returns a shuffled copy, advancing the RNG once per Fisher–Yates swap. */
export function shuffle<T>(array: readonly T[], rngState: RngState): T[] {
  const result = [...array];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = Math.floor(nextRandom(rngState) * (index + 1));
    const current = result[index]!;
    result[index] = result[target]!;
    result[target] = current;
  }
  return result;
}
