import { getHeroHealth } from '../../engine/index';
import type { CardCatalog, MatchEvent, MatchState, PlayerId } from '../../engine/index';
import type { EntityRef } from '../../effects/index';
import type { HeroDef } from '../../content/index';

export interface HistoryEntry {
  id: number;
  player: PlayerId;
  kind: 'card' | 'attack' | 'heroPower' | 'discover';
  cardId: string;
  targetCardId?: string;
  outcomes: string[];
  auto?: boolean;
}
export interface HistoryContext {
  before: MatchState;
  after: MatchState;
  catalog: CardCatalog;
  heroes: readonly HeroDef[];
}
export function historyLabel(entry: HistoryEntry): string {
  return entry.kind === 'discover' ? `Раскопка${entry.auto ? ' (случайно)' : ''}`
    : entry.kind === 'attack' ? 'Атака' : entry.kind === 'heroPower' ? 'Сила героя' : 'Карта';
}

/** One dispatch can also contain independent automatic choices by other owners. */
export function buildHistory(events: readonly MatchEvent[], context: HistoryContext, firstId = 1): HistoryEntry[] {
  const { before, after, catalog, heroes } = context;
  const instances = new Map<number, string>();
  for (const state of [before, after]) for (const p of state.players) {
    for (const card of [...p.board, ...p.hand, ...p.graveyard]) instances.set(card.instanceId, card.cardId);
    if (p.weapon) instances.set(p.weapon.instanceId, p.weapon.cardId);
  }
  for (const e of events) {
    if ('card' in e) instances.set(e.card.instanceId, e.card.cardId);
    if ('instanceId' in e && 'cardId' in e) instances.set(e.instanceId, e.cardId);
    if (e.type === 'minionSummoned' && e.target.kind === 'minion' && e.target.instanceId !== undefined) instances.set(e.target.instanceId, e.cardId);
  }
  function cardId(ref: EntityRef): string {
    if (ref.kind === 'hero') return heroes[ref.player]!.id;
    return 'instanceId' in ref && ref.instanceId !== undefined ? instances.get(ref.instanceId) ?? '' : '';
  }
  const name = (id: string) => catalog.get(id)?.name ?? heroes.find(h => h.id === id)?.name ?? 'Персонаж';
  const targetName = (ref: EntityRef) => name(cardId(ref));
  const outcomes: string[] = [];
  for (const e of events) {
    switch (e.type) {
      case 'heroDamaged': outcomes.push(`${heroes[e.player]!.name}: −${e.amount}`); break;
      case 'minionDamaged': outcomes.push(`${targetName(e.target)}: −${e.amount}`); break;
      case 'minionDied': outcomes.push(`${name(e.cardId)} погибает`); break;
      case 'healed': outcomes.push(`${targetName(e.target)}: +${e.amount} здоровья`); break;
      case 'armorGained': outcomes.push(`Получено ${e.amount} ед. брони`); break;
      case 'minionSummoned': outcomes.push(`Призвано: ${name(e.cardId)}`); break;
      case 'cardDrawn': outcomes.push('Взята карта'); break;
      case 'matchEnded':
        for (const player of [0, 1] as const) {
          const hero = after.players[player].hero;
          if (getHeroHealth(hero) <= 0) outcomes.push(`${heroes[player]!.name} погибает`);
        }
        outcomes.push(e.winner === 'draw' ? 'Ничья' : `Победа: ${heroes[e.winner]!.name}`); break;
    }
  }
  // Freeze has no public engine event; project only newly frozen statuses of this dispatch.
  for (const player of [0, 1] as const) {
    const old = before.players[player];
    const next = after.players[player];
    for (const entity of [next.hero, ...next.board]) {
      const prior = 'instanceId' in entity ? old.board.find(m => m.instanceId === entity.instanceId) : old.hero;
      if (entity.statuses.some(s => s.status === 'frozen') && !prior?.statuses.some(s => s.status === 'frozen')) {
        outcomes.push(`Заморожено: ${'cardId' in entity ? name(entity.cardId) : heroes[player]!.name}`);
      }
    }
  }
  const result: HistoryEntry[] = [];
  function add(player: PlayerId, kind: HistoryEntry['kind'], id: string, target?: EntityRef) {
    const targetId = target && cardId(target);
    const entry: HistoryEntry = { id: firstId + result.length, player, kind, cardId: id,
      outcomes: [...new Set(outcomes)].slice(0, 5) };
    if (targetId) entry.targetCardId = targetId;
    result.push(entry);
    return entry;
  }
  for (const e of events) {
    if (e.type === 'cardPlayed') add(e.player, 'card', e.card.cardId, e.target);
    if (e.type === 'attackDeclared') {
      const weapon = before.players[e.attacker.player].weapon;
      add(e.attacker.player, 'attack', e.attacker.kind === 'hero' && weapon ? weapon.cardId : cardId(e.attacker), e.defender);
    }
    if (e.type === 'heroPowerUsed') add(e.player, 'heroPower', e.cardId, e.target);
    if (e.type === 'discoverChosen') {
      const entry = add(e.player, 'discover', e.cardId);
      if (e.auto) entry.auto = true;
      // An automatic choice is independent of the combat that triggered it.
      if (e.auto) entry.outcomes = [];
    }
  }
  if (!result.length && events.some(e => e.type === 'matchEnded')) {
    add(before.activePlayer, 'card', heroes[before.activePlayer]!.id);
  }
  return result;
}

export function appendHistory(history: readonly HistoryEntry[], entries: readonly HistoryEntry[]): HistoryEntry[] {
  return [...entries].reverse().concat(history).slice(0, 12);
}
