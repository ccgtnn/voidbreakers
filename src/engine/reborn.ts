import type { MinionState } from './entities/types';

/** Preserve original neighbours, including those already returned in this wave. */
export function rebornPosition(original: number[], instanceId: number, board: MinionState[],
  returned: ReadonlyMap<number, number>): number {
  const index = original.indexOf(instanceId);
  const locate = (id: number) => board.findIndex(unit => unit.instanceId === (returned.get(id) ?? id));
  for (let next = index + 1; next < original.length; next++) {
    const right = locate(original[next]!);
    if (right >= 0) return right;
  }
  for (let previous = index - 1; previous >= 0; previous--) {
    const left = locate(original[previous]!);
    if (left >= 0) return left + 1;
  }
  return Math.min(index, board.length);
}
