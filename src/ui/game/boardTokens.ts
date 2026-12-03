import { computed } from 'vue';
import type { PlayerId } from '../../engine/index';
import { animationCompleted, animationStep, match } from './store';
import { catalog } from './catalog';
import { boardMinion } from './selectors';
import { statusPresentation } from './mechanicView';
import { animationTarget } from './animationQueue';

type Token = ReturnType<typeof boardMinion>;
/** Presentation tokens only. shown and match are never mutated or reconstructed. */
export function useBoardTokens(current: () => Token[], player: () => PlayerId) {
  return computed(() => {
    const rows = current().map((entry, position) => ({ entry, position, dying: false }));
    const completed = animationCompleted.value;
    for (const item of [...completed, ...(animationStep.value?.items ?? [])]) {
      const ref = animationTarget(item);
      if (ref.player !== player()) continue;
      const index = rows.findIndex(row => row.entry.instanceId === ref.instanceId);
      if (item.kind === 'death' && index >= 0) {
        if (completed.includes(item)) rows.splice(index, 1);
        else rows[index]!.dying = true;
      }
      if (item.kind === 'summon' && index < 0) {
        const owner = match.value.players[player()];
        const final = owner.board.find(m => m.instanceId === ref.instanceId);
        const card = catalog.get(item.event.cardId)!;
        const entry: Token = final ? boardMinion(final, []) : { card, instanceId: ref.instanceId!,
          attack: card.attack ?? 0, health: card.health ?? 0, taunt: false, divineShield: false,
          stealth: false, frozen: false, canAttack: false, legendary: card.rarity === 'legendary', damaged: false };
        const position = final ? owner.board.indexOf(final) : rows.length;
        rows.splice(Math.min(position, rows.length), 0, { entry, position, dying: false });
      }
    }
    return rows.map((row, position) => ({ ...row, position,
      entry: statusPresentation(row.entry, { kind: 'minion', player: player(), instanceId: row.entry.instanceId },
        completed, animationStep.value?.items ?? []),
    }));
  });
}
