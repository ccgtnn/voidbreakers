import type { Effect, EffectContinuation } from '../types/effects';
import type { EffectContext } from '../api';
import type { EffectHandlers } from './handlers';
import { damage, destroy, heal } from './combat';
import { addKeyword, addStatus, modifyStat, removeStatus } from './modifiers';
import { createCard, discard, equipWeapon, destroyWeapon, draw, gainManaCrystal, gainArmor, loseArmor, summon } from './resources';
import { evaluateValue, matchesCondition } from './values';
import { playerFor, resolveTargets } from './targets';
import { addTrigger } from './triggers';
import { isSingleMinionDamage } from './target-died';

export class UnsupportedEffectError extends Error {
  constructor(type: Effect['type']) {
    super(`Effect executor is not implemented: ${type}`);
    this.name = 'UnsupportedEffectError';
  }
}

/** Exhaustive registry: adding an Effect member requires a handler. */
export const effectHandlers: EffectHandlers = Object.freeze({
  damage: (effect, context) => { damage(effect, context); },
  heal, gainArmor, loseArmor, draw, gainManaCrystal, discard, destroy, modifyStat, addKeyword, addStatus, removeStatus,
  summon, equipWeapon, createCard, destroyWeapon, addTrigger,
  takeControl: (effect, context) => {
    for (const target of resolveTargets(effect.target, context)) context.api.takeControl(context.player, target);
  },
  copyFromDeck: (effect, context) => {
    if (!context.api.copyFromDeck) throw new UnsupportedEffectError('copyFromDeck');
    context.api.copyFromDeck(context.player, playerFor(effect.side, context), evaluateValue(effect.count, context));
  },
  transform: (effect, context) => {
    for (const target of resolveTargets(effect.target, context)) {
      context.api.transform(target, effect.cardId);
    }
  },
  if: (effect, context, run) => {
    run(matchesCondition(effect.condition, context) ? effect.then : effect.else ?? [], context);
  },
  chooseOne: (effect, context) => {
    if (!context.api.chooseOne) throw new UnsupportedEffectError('chooseOne');
    context.api.chooseOne(effect.options, [], context);
  },
  discover: (effect, context) => {
    if (!context.api.discover) throw new UnsupportedEffectError('discover');
    context.api.discover(context.player, effect.pool, effect.then ?? [], context);
  },
});

export function runEffects(effects: readonly Effect[], context: EffectContext,
  continuation: EffectContinuation[] = []): boolean {
  const tail = (index: number): EffectContinuation[] => [
    { effects: effects.slice(index), ...(context.chosenTarget ? { chosenTarget: context.chosenTarget } : {}),
      ...(context.eventTarget ? { eventTarget: context.eventTarget } : {}) },
    ...continuation,
  ];
  let pendingDamage: Extract<Effect, { type: 'damage' }> | undefined;
  for (let index = 0; index < effects.length; index++) {
    const effect = pendingDamage ?? effects[index]!;
    pendingDamage = undefined;
    const next = effects[index + 1];
    if (effect.type === 'discover' && continuation.some(step => step.effects.length)) {
      if (!context.api.discover) throw new UnsupportedEffectError('discover');
      return context.api.discover(context.player, effect.pool, effect.then ?? [], context, tail(index + 1)) === true;
    }
    if (effect.type === 'chooseOne') {
      if (!context.api.chooseOne) throw new UnsupportedEffectError('chooseOne');
      return context.api.chooseOne(effect.options, tail(index + 1), context);
    }
    if (effect.type === 'if' && effect.condition.type !== 'targetDied') {
      return runEffects(matchesCondition(effect.condition, context) ? effect.then : effect.else ?? [],
        context, tail(index + 1));
    }
    if (effect.type === 'destroy' && typeof effect.target !== 'string' && effect.target.type === 'chosen'
        && next?.type === 'damage' && typeof next.amount === 'object' && next.amount.type === 'targetStat'
        && next.amount.stat === 'attack') {
      const [target] = resolveTargets(effect.target, context);
      if (target) {
        const amount = context.api.readStat(target, next.amount.stat);
        context.api.destroy(target);
        // The next effect still uses the ordinary damage path and its checkpoint.
        pendingDamage = { ...next, amount };
      } else index++;
      continue;
    }
    if (next?.type === 'if' && next.condition.type === 'targetDied' && isSingleMinionDamage(effect)) {
      const resolveDeath = context.resolveDamageDeath;
      if (!resolveDeath) throw new UnsupportedEffectError('if');
      const died = damage(effect, context, resolveDeath);
      return runEffects(died ? next.then : next.else ?? [], context, tail(index + 2));
    }
    // Registry keys and discriminants are coupled by EffectHandlers above.
    effectHandlers[effect.type](effect as never, context, runEffects);
  }
  const [next, ...rest] = continuation;
  if (next) {
    const resumed = { ...context };
    delete resumed.chosenTarget;
    delete resumed.eventTarget;
    if (next.eventTarget) resumed.eventTarget = next.eventTarget;
    if (next.chosenTarget) resumed.chosenTarget = next.chosenTarget;
    return runEffects(next.effects, resumed, rest);
  }
  return false;
}
