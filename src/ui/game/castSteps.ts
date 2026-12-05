import { createMinion, type MatchEvent, type MatchState, type MinionState, type PlayerId } from '../../engine/index';
import { requiresTarget, type EntityRef } from '../../effects/index';
import { catalog } from './catalog';
import { entranceKind, spellElement, type EntranceKind, type SpellElement } from './vfx';

export interface Preplacement { minion: MinionState; player: PlayerId; position: number }
export interface PlayOrigin { instanceId: number; x: number; y: number }
export interface AnimationContext {
  before?: MatchState; after?: MatchState; viewer?: PlayerId; bot?: PlayerId | null; origin?: PlayOrigin; position?: number; preplacement?: Preplacement;
}
export type CastItem =
  | { kind: 'battlecryAim'; event: Extract<MatchEvent, { type: 'cardPlayed' }>; source: EntityRef }
  | { kind: 'castShow'; event: Extract<MatchEvent, { type: 'cardPlayed' | 'secretRevealed' }>; large: boolean; botReveal: boolean; element: SpellElement }
  | { kind: 'armorHit'; event: Extract<MatchEvent, { type: 'heroDamaged' }>; amount: number; remaining: number; shattered: boolean };
export interface PlayedSummon {
  preplaced?: boolean; played?: boolean; entrance?: EntranceKind; origin?: PlayOrigin; landing?: MinionState; position?: number;
}
export function cardShow(event: MatchEvent, context: AnimationContext): CastItem | undefined {
  if (event.type !== 'cardPlayed' && event.type !== 'secretRevealed') return;
  const card = catalog.get(event.card.cardId);
  if (event.type === 'secretRevealed') return card
    ? { kind: 'castShow', event, large: true, botReveal: true, element: spellElement(card) } : undefined;
  if (card?.secret) return; // Playing an unrevealed secret never shows its face.
  const botReveal = event.player === context.bot && event.player !== (context.viewer ?? 0);
  if (card && botReveal) {
    return { kind: 'castShow', event, large: true, botReveal: true, element: spellElement(card) };
  }
}
export function playedSummon(event: Extract<MatchEvent, { type: 'minionSummoned' }>, events: readonly MatchEvent[], context: AnimationContext): PlayedSummon {
  const played = events.find((e): e is Extract<MatchEvent, { type: 'cardPlayed' }> =>
    e.type === 'cardPlayed' && e.player === event.player && e.card.instanceId === event.target.instanceId);
  if (!played) return {};
  const card = catalog.get(event.cardId);
  const landing = card && createMinion(event.target.instanceId!, card, event.player, context.before?.turn ?? 0);
  if (landing) Object.assign(landing.stats, played.card.stats);
  return { played: true, preplaced: context.preplacement?.minion.instanceId === event.target.instanceId, ...(context.position !== undefined ? { position: context.position } : {}), entrance: card ? entranceKind(card) : 'default',
    ...(landing ? { landing } : {}),
    ...(context.origin?.instanceId === event.target.instanceId ? { origin: context.origin } : {}) };
}
export const castTarget = (item: CastItem): EntityRef => ({ kind: 'hero', player: item.event.player });

/** The chosen target and the landing identity both come from this dispatch's journal. */
export function battlecryAim(event: Extract<MatchEvent, { type: 'minionSummoned' }>, events: readonly MatchEvent[]): CastItem | undefined {
  const played = events.find((e): e is Extract<MatchEvent, { type: 'cardPlayed' }> =>
    e.type === 'cardPlayed' && e.player === event.player && e.card.instanceId === event.target.instanceId);
  const card = played && catalog.get(played.card.cardId);
  if (played?.target && card?.type === 'minion' && requiresTarget(card)) {
    return { kind: 'battlecryAim', event: played, source: event.target };
  }
}
