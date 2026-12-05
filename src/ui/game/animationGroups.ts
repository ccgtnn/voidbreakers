import type { AnimationStep } from './animationQueue';
import type { AnimationGroup } from './animationSpeed';

/** A parallel phase belongs entirely to its primary kind, including nested VFX. */
export const STEP_GROUP = {
  attack: 'combat', impact: 'combat', death: 'combat', armorHit: 'combat',
  castShow: 'effects', summon: 'effects', projectile: 'effects', wave: 'effects',
  battlecryAim: 'effects', secretSet: 'effects',
  freeze: 'effects', thaw: 'effects', shieldPop: 'effects', shieldGain: 'effects',
  smoke: 'effects', taunt: 'effects', statusFlash: 'effects', transform: 'effects',
  power: 'effects', armor: 'effects', weaponBreak: 'effects',
  draw: 'choices', burn: 'choices', fatigue: 'choices',
  mulliganDeal: 'choices', mulliganReturn: 'choices', mulliganReplace: 'choices', mulliganSettle: 'choices',
  coinToss: 'choices', coinFly: 'choices', discoverEnter: 'choices', discoverPick: 'choices',
  discoverAuto: 'choices', discoverFly: 'choices',
  move: 'service', heroCrack: 'service', heroShatter: 'service', resultBanner: 'service', resultButtons: 'service',
} as const satisfies Record<AnimationStep['kind'], AnimationGroup>;
