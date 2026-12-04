import type { MatchState, PlayerId } from '../../engine/index';
import type { EntityRef } from '../../effects/index';
import { animationTarget, characterKey, type AnimationItem } from './animationQueue';
import { projectBoardTokens } from './boardTokens';
import { boardMinion } from './selectors';

/** Snapshot bodies keep running motion if a live identity disappears during the step. */
export function historicalCharacters(before: MatchState, after: MatchState, current: MatchState,
  completed: readonly AnimationItem[], active: readonly AnimationItem[]) {
  const refs: EntityRef[] = active.flatMap(item => [animationTarget(item),
    ...(item.kind === 'attack' ? [item.event.defender] : []),
    ...(item.kind === 'battlecryAim' && item.event.target ? [item.event.target] : [])]);
  return ([0, 1] as PlayerId[]).flatMap(player => {
    const old = before.players[player].board.map(m => boardMinion(m, []));
    const next = after.players[player].board.map(m => boardMinion(m, []));
    const projected = projectBoardTokens(old, player, after, completed, active).map(r => r.entry);
    const candidates = new Map<number, { entry: typeof old[number]; position: number; count: number }>();
    for (const row of [old, next, projected]) row.forEach((entry, position) => {
      if (!candidates.has(entry.instanceId)) candidates.set(entry.instanceId, { entry, position, count: row.length });
    });
    return [...candidates.values()].flatMap(candidate => {
      const ref: EntityRef = { kind: 'minion', player, instanceId: candidate.entry.instanceId };
      if (!refs.some(r => characterKey(r) === characterKey(ref))) return [];
      const missing = !current.players[player].board.some(m => m.instanceId === ref.instanceId);
      return [{ ...candidate, player, ref, key: characterKey(ref), missing }];
    });
  });
}
