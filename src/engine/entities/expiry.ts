import type { Duration, EntityRef, PlayerId } from '../../effects/index';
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
export function expireSources(state: MatchState): void {
  const keep = (entry: { duration: Duration; source: EntityRef }) =>
    entry.duration !== 'whileSourceAlive' || onBoard(state, entry.source);
  for (const { stats, characters } of statCollections(state)) {
    for (const stat of stats) stat.modifiers = stat.modifiers.filter(keep);
    for (const entity of characters) entity.statuses = entity.statuses.filter((entry) => entry.status === 'frozen' || keep(entry));
  }
}

export function expireTurn(state: MatchState): void {
  for (const { player, stats, characters } of statCollections(state)) {
    const keep = (entry: Expiry & { duration: Duration }) => entry.duration !== 'thisTurn'
      && !(player === state.activePlayer && entry.expiresOnTurn !== undefined && entry.expiresOnTurn <= state.turn);
    for (const stat of stats) stat.modifiers = stat.modifiers.filter(keep);
    for (const entity of characters) entity.statuses = entity.statuses.filter((entry) => entry.status === 'frozen' || keep(entry));
  }
  expireSources(state);
}
