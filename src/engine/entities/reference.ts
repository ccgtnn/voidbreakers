import type { EntityRef } from '../../effects/index';
import type { MatchState } from '../state';

/** Follow a physical minion's identity without rewriting stored historical provenance. */
export function currentReference(state: MatchState, ref: EntityRef): EntityRef {
  if (ref.kind !== 'minion' || ref.instanceId === undefined || ref.zone && ref.zone !== 'board') return ref;
  for (const player of [0, 1] as const) {
    if (state.players[player].board.some(minion => minion.instanceId === ref.instanceId)) return { ...ref, player };
  }
  return ref;
}
