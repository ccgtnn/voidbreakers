import { getHeroHealth, getMinionHealth, getStat, hasProperty } from '../engine/index';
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
        + getMinionHealth(minion) * weights.minionHealth + weights.minionAlive
        - Math.max(0, getStat(minion.stats.attack)) * minion.attacksThisTurn * weights.spentAttack;
      const cardKeywords = catalog.get(minion.cardId)?.keywords ?? [];
      const names = new Set([...cardKeywords.map((keyword) =>
        typeof keyword === 'string' ? keyword : keyword.type),
        ...minion.statuses.map((entry) => entry.status)]);
      // CardDef supplies numeric amounts; hasProperty also sees effect statuses.
      for (const name of names) {
        if (!(name in weights) || !hasProperty(minion, name)) continue;
        const matching = cardKeywords.filter((keyword) =>
          (typeof keyword === 'string' ? keyword : keyword.type) === name);
        const amount = matching.length ? matching.reduce((sum, keyword) =>
          sum + (typeof keyword === 'string' ? 1 : keyword.amount), 0) : 1;
        value += weights[name as keyof Weights] * amount;
      }
    }
    value += getStat(owner.hero.stats.attack) * weights.weapon;
    if (owner.weapon) value += getStat(owner.weapon.stats.attack)
      * getStat(owner.weapon.stats.durability) * weights.weapon;
    return value;
  }
  function threat(owner: PlayerState, defender: PlayerState): number {
    const attack = owner.board.reduce((sum, minion) => sum +
      (hasProperty(minion, 'frozen') ? 0 : Math.max(0, getStat(minion.stats.attack))), 0);
    const health = Math.max(1, getHeroHealth(defender.hero) + defender.hero.armor);
    return weights.lethalThreat * Math.min(1, attack / health) ** 2;
  }
  const mine = state.players[player], theirs = state.players[player === 0 ? 1 : 0];
  return side(mine) - side(theirs) + threat(mine, theirs) - threat(theirs, mine);
}
