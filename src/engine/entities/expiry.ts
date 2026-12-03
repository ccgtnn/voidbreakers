import type { Duration, EntityRef, PlayerId } from '../../effects/index';
import { statusProperties, reportStatusLosses } from './statuses';
import type { MatchEvent } from '../events';
import type { StoredStatus } from './types';
import type { MatchState } from '../state';
import { statCollections } from './collections';

export interface Expiry { expiresOnTurn?: number }

/** nextTurn always means the next owner turn, even when applied during that owner's turn. */
export function expiryFor(state: MatchState, player: PlayerId, duration: Duration): Expiry {
  if (duration === 'nextTurn') return { expiresOnTurn: state.turn + (state.activePlayer === player ? 2 : 1) };
  if (typeof duration === 'object') {
    const turns = Math.max(0, Math.floor(duration.turns));
    return { expiresOnTurn: turns === 0 ? state.turn - 1
      : state.turn + (state.activePlayer === player ? 0 : 1) + 2 * (turns - 1) };
  }
  return {};
}

function onBoard(state: MatchState, source: EntityRef): boolean {
  if (source.zone && source.zone !== 'board') return false;
  const owner = state.players[source.player];
  if (source.kind === 'minion') return owner.board.some((entry) => entry.instanceId === source.instanceId);
  if (source.kind === 'weapon') return owner.weapon?.instanceId === source.instanceId;
  return source.kind === 'hero' || source.kind === 'player';
}

/** whileSourceAlive follows physical board presence; lethal entities leave during the death phase. */
export function expireSources(state: MatchState, events: MatchEvent[] = [],
  collections = statCollections(state)): void {
  const keep = (entry: { duration: Duration; source: EntityRef }) =>
    entry.duration !== 'whileSourceAlive' || onBoard(state, entry.source);
  for (const { player, stats, characters } of collections) {
    for (const stat of stats) if (stat.modifiers.length) stat.modifiers = stat.modifiers.filter(keep);
    expireStatuses(characters, player, keep, events);
  }
}

export function expireTurn(state: MatchState, events: MatchEvent[] = []): void {
  for (const { player, stats, characters } of statCollections(state)) {
    const keep = (entry: Expiry & { duration: Duration }) => entry.duration !== 'thisTurn'
      && !(player === state.activePlayer && entry.expiresOnTurn !== undefined && entry.expiresOnTurn <= state.turn);
    for (const stat of stats) stat.modifiers = stat.modifiers.filter(keep);
    expireStatuses(characters, player, keep, events);
  }
  expireSources(state, events);
}

function expireStatuses(characters: ReturnType<typeof statCollections>[number]['characters'], player: number,
  keep: (entry: Pick<StoredStatus, 'duration' | 'source' | 'expiresOnTurn'>) => boolean, events: MatchEvent[]): void {
  for (const entity of characters) {
    const before = statusProperties(entity);
    if ('grantedKeywords' in entity && entity.grantedKeywords) entity.grantedKeywords = entity.grantedKeywords.filter(keep);
    entity.statuses = entity.statuses.filter(entry => entry.status === 'frozen' || keep(entry));
    const target: EntityRef = 'instanceId' in entity
      ? { kind: 'minion', player: player as PlayerId, instanceId: entity.instanceId }
      : { kind: 'hero', player: player as PlayerId };
    reportStatusLosses(entity, before, target, 'expired', events);
  }
}
