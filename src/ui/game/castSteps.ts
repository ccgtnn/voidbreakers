import type { MatchEvent, MatchState, PlayerId } from '../../engine/index';
import type { EntityRef } from '../../effects/index';
import { catalog } from './catalog';
import { entranceKind, spellElement, type EntranceKind, type SpellElement } from './vfx';

export interface PlayOrigin { instanceId: number; x: number; y: number }
export interface AnimationContext {
  before?: MatchState; after?: MatchState; viewer?: PlayerId; bot?: PlayerId | null; origin?: PlayOrigin;
}
export type CastItem =
  | { kind: 'castShow'; event: Extract<MatchEvent, { type: 'cardPlayed' }>; large: boolean; botReveal: boolean; element: SpellElement }
  | { kind: 'armorHit'; event: Extract<MatchEvent, { type: 'heroDamaged' }>; amount: number; remaining: number; shattered: boolean };
export interface PlayedSummon {
  played?: boolean; entrance?: EntranceKind; origin?: PlayOrigin;
}
export function cardShow(event: MatchEvent, context: AnimationContext): CastItem | undefined {
  if (event.type !== 'cardPlayed') return;
  const card = catalog.get(event.card.cardId);
  const large = event.player === context.bot || event.player !== (context.viewer ?? 0);
  const botReveal = event.player === context.bot && event.player !== (context.viewer ?? 0);
  if (card && botReveal || card?.type === 'spell' || card?.type === 'minion' && large) {
    return { kind: 'castShow', event, large, botReveal, element: spellElement(card) };
  }
}
export function playedSummon(event: Extract<MatchEvent, { type: 'minionSummoned' }>, events: readonly MatchEvent[], context: AnimationContext): PlayedSummon {
  const played = events.some(e => e.type === 'cardPlayed' && e.card.instanceId === event.target.instanceId);
  if (!played) return {};
  const card = catalog.get(event.cardId);
  return { played: true, entrance: card ? entranceKind(card) : 'default',
    ...(context.origin?.instanceId === event.target.instanceId ? { origin: context.origin } : {}) };
}
export const castTarget = (item: CastItem): EntityRef => ({ kind: 'hero', player: item.event.player });
