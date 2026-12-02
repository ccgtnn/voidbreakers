import { getHeroHealth, getMinionHealth, getStat } from '../engine/index';
import type { CardCatalog, MatchState, PlayerId, PlayerState } from '../engine/index';
import { DEFAULT_WEIGHTS } from './weights';
import type { Weights } from './weights';

/** Pure, symmetric evaluation; hidden cards are never inspected. */
export function evaluate(state: MatchState, catalog: CardCatalog, player: PlayerId,
  weights: Weights = DEFAULT_WEIGHTS): number {
  if (state.winner !== null) {
    if (state.winner === player) return Infinity;
    if (state.winner === (player === 0 ? 1 : 0)) return -Infinity;
    return 0;
  }
  function side(owner: PlayerState): number {
    let value = (getHeroHealth(owner.hero) + owner.hero.armor) * weights.heroHealth
      + owner.hand.length * weights.handCard;
    for (const minion of owner.board) {
      value += getStat(minion.stats.attack) * weights.minionAttack
        + getMinionHealth(minion) * weights.minionHealth;
      // CardDef supplies the keyword; consumed/removed keywords no longer score.
      for (const keyword of catalog.get(minion.cardId)?.keywords ?? []) {
        const name = typeof keyword === 'string' ? keyword : keyword.type;
        if (!minion.keywords.some((current) =>
          (typeof current === 'string' ? current : current.type) === name)) continue;
        value += weights[name] * (typeof keyword === 'string' ? 1 : keyword.amount);
      }
    }
    if (owner.weapon) value += getStat(owner.weapon.stats.attack)
      * getStat(owner.weapon.stats.durability) * weights.weapon;
    return value;
  }
  return side(state.players[player]) - side(state.players[player === 0 ? 1 : 0]);
}
