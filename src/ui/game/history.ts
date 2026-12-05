import { eventLabel } from './log';
import { getHeroHealth } from '../../engine/index';
import type { CardCatalog, MatchEvent, MatchState, PlayerId } from '../../engine/index';
import type { EntityRef } from '../../effects/index';
import type { HeroDef } from '../../content/index';

export interface HistoryEntry {
  id: number;
  player: PlayerId;
  kind: 'card' | 'attack' | 'heroPower' | 'discover' | 'secret' | 'secretReveal';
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
  if (entry.kind === 'secret') return 'Секрет установлен';
  if (entry.kind === 'secretReveal') return 'Секрет раскрыт';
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
  const ending: string[] = [];
  for (const e of events) {
    switch (e.type) {
      case 'heroDamaged': outcomes.push(`${heroes[e.player]!.name}: −${e.amount}`); break;
      case 'minionDamaged': outcomes.push(`${targetName(e.target)}: −${e.amount}`); break;
      case 'minionDied': outcomes.push(`${name(e.cardId)} погибает`); break;
      case 'healed': outcomes.push(`${targetName(e.target)}: +${e.amount} здоровья`); break;
      case 'armorGained': outcomes.push(`Получено ${e.amount} ед. брони`); break;
      case 'minionSummoned': outcomes.push(`Призвано: ${name(e.cardId)}`); break;
      case 'cardDrawn': outcomes.push('Взята карта'); break;
      case 'statusGained':
        outcomes.push(e.status === 'frozen' ? `Заморожено: ${targetName(e.target)}` : `${targetName(e.target)}: ${eventLabel(e)}`); break;
      case 'statusLost': outcomes.push(`${targetName(e.target)}: ${eventLabel(e)}`); break;
      case 'matchEnded':
        for (const player of [0, 1] as const) {
          const hero = after.players[player].hero;
          if (getHeroHealth(hero) <= 0) ending.push(`${heroes[player]!.name} погибает`);
        }
        ending.push(e.winner === 'draw' ? 'Ничья' : `Победа: ${heroes[e.winner]!.name}`); break;
    }
  }
  // Keep the result of the match visible even after a large combat/deathrattle chain.
  const finalOutcomes = [...new Set(ending)];
  const actionOutcomes = [...new Set(outcomes)].filter(line => !finalOutcomes.includes(line))
    .slice(0, 5 - finalOutcomes.length).concat(finalOutcomes);
  const result: HistoryEntry[] = [];
  function add(player: PlayerId, kind: HistoryEntry['kind'], id: string, target?: EntityRef) {
    const targetId = target && cardId(target);
    const entry: HistoryEntry = { id: firstId + result.length, player, kind, cardId: id,
      outcomes: [...actionOutcomes] };
    if (targetId) entry.targetCardId = targetId;
    result.push(entry);
    return entry;
  }
  for (const e of events) {
    if (e.type === 'cardPlayed') {
      if (catalog.get(e.card.cardId)?.secret) add(e.player, 'secret', '');
      else add(e.player, 'card', e.card.cardId, e.target);
    }
    if (e.type === 'secretRevealed') add(e.player, 'secretReveal', e.card.cardId);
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
