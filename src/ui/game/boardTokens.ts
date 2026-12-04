import { computed } from 'vue';
import { createMinion, type MatchState, type PlayerId } from '../../engine/index';
import { animationCompleted, animationItems, animationAfter } from './store';
import { catalog } from './catalog';
import { boardMinion } from './selectors';
import { statusPresentation } from './mechanicView';
import { animationTarget, type AnimationItem } from './animationQueue';

type Token = ReturnType<typeof boardMinion>;
/** Presentation tokens only. shown and match are never mutated or reconstructed. */
export function useBoardTokens(current: () => Token[], player: () => PlayerId) {
  return computed(() => projectBoardTokens(current(), player(), animationAfter.value, animationCompleted.value, animationItems.value));
}
export function projectBoardTokens(tokens: Token[], player: PlayerId, finalState: MatchState,
  completed: readonly AnimationItem[], active: readonly AnimationItem[]) {
  const rows = tokens.map((entry, position) => ({ entry, position, dying: false }));
  for (const item of [...completed, ...active]) {
    const ref = animationTarget(item);
    if (ref.player !== player) continue;
    const index = rows.findIndex(row => row.entry.instanceId === ref.instanceId);
    if (item.kind === 'transform') {
      const old = rows.findIndex(row => row.entry.instanceId === item.event.fromInstanceId
        && row.entry.card.id === item.event.fromCardId);
      const card = catalog.get(item.event.toCardId);
      if (old >= 0 && card?.type === 'minion' && ref.instanceId !== undefined) {
        // Event identity keeps the slot, even if this instance transforms again or dies later.
        rows[old]!.entry = boardMinion(createMinion(ref.instanceId, card, player, 0), []);
      }
    }
    if (item.kind === 'death' && index >= 0) {
      if (completed.includes(item)) rows.splice(index, 1);
      else rows[index]!.dying = true;
    }
    if (item.kind === 'summon' && index < 0) {
      const owner = finalState.players[player];
      const final = owner.board.find(m => m.instanceId === ref.instanceId);
      const card = catalog.get(item.event.cardId)!;
      const entry: Token = item.landing ? boardMinion(item.landing, []) : final ? boardMinion(final, []) : { card, instanceId: ref.instanceId!,
        attack: card.attack ?? 0, health: card.health ?? 0, taunt: false, divineShield: false,
        stealth: false, frozen: false, canAttack: false, legendary: card.rarity === 'legendary', damaged: false };
      const position = final ? owner.board.indexOf(final) : rows.length;
      rows.splice(Math.min(position, rows.length), 0, { entry, position, dying: false });
    }
  }
  return rows.map((row, position) => ({ ...row, position,
    entry: statusPresentation(row.entry, { kind: 'minion', player, instanceId: row.entry.instanceId },
      completed, active),
  }));
}
