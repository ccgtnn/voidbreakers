import { shallowRef } from 'vue';
import { createMinion, type CardInstance, type PlayerId } from '../../engine/index';
import { catalog } from './catalog';
import { entranceKind } from './vfx';
import { ANIMATION_MS, motionFactor, type AnimationStep } from './animationQueue';
import type { PlayOrigin, Preplacement } from './castSteps';

/** The selected hand card's presentation only; never inserted into MatchState. */
export const preplacement = shallowRef<(Preplacement & { step: AnimationStep; landed: boolean })>();
export function beginPreplacement(card: CardInstance, player: PlayerId, position: number, turn: number,
  reduced: boolean, speed: number, origin?: PlayOrigin) {
  const definition = catalog.get(card.cardId)!;
  const minion = createMinion(card.instanceId, definition, player, turn);
  Object.assign(minion.stats, card.stats);
  const entrance = entranceKind(definition);
  const duration = ANIMATION_MS[entrance === 'legendary' ? 'legendaryLanding' : 'landing'] * motionFactor(reduced, speed);
  const step: AnimationStep = { kind: 'summon', reduced, speed, duration, items: [{ kind: 'summon', played: true,
    entrance, ...(origin ? { origin } : {}), landing: minion, position,
    event: { type: 'minionSummoned', player, cardId: card.cardId,
      target: { kind: 'minion', player, instanceId: card.instanceId } } }] };
  preplacement.value = { minion, player, position, step, landed: false };
}
export function landPreplacement(expected: NonNullable<typeof preplacement.value>) {
  if (preplacement.value === expected) preplacement.value = { ...expected, landed: true };
}
