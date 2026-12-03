import type { CardInstance, MatchState, PlayerId } from '../../engine/index';
import type { AnimationStep } from './animationQueue';

/** Landed structure flights remain visible until shown commits, without mutating either snapshot. */
export function structureHand(before: MatchState, after: MatchState, player: PlayerId, completed: readonly AnimationStep[]): CardInstance[] {
  let hand = before.players[player].hand;
  for (const step of completed) {
    const data = step.structure;
    if (data?.player !== player) continue;
    if (step.kind === 'mulliganSettle') {
      hand = data.cards.flatMap(c => after.players[player].hand.find(next => next.instanceId === c.instanceId) ?? []);
    }
    if (step.kind === 'coinFly' || step.kind === 'discoverPick' || step.kind === 'discoverFly') {
      const selected = data.cards[data.selected[0] ?? 0];
      const arrival = after.players[player].hand.find(c => c.cardId === selected?.cardId
        && !hand.some(old => old.instanceId === c.instanceId));
      if (arrival) hand = [...hand, arrival];
    }
  }
  return hand;
}
export function hideStructureHand(state: MatchState, player: PlayerId, completed: readonly AnimationStep[]) {
  return state.pendingChoices.some(c => c.kind === 'mulligan' && c.player === player)
    && !completed.some(s => s.kind === 'mulliganSettle' && s.structure?.player === player);
}
