import type { Ability, CardDef } from './types/cards';
import type { Effect } from './types/effects';
import { isSingleMinionDamage } from './run/target-died';

type VisitContext = { trigger: string; chosenAllowed: boolean; attackTrigger: string | undefined };

const abilityContext = (ability: Ability): VisitContext => ({
  trigger: ability.trigger.on,
  attackTrigger: ['beforeAttack', 'afterAttack'].includes(ability.trigger.on) ? ability.trigger.on : undefined,
  chosenAllowed: ability.trigger.on === 'battlecry' || ability.trigger.on === 'spell',
});

/** Validate list-local suspension points and targets unavailable to the player. */
export function validateCard(card: CardDef, lookup?: (cardId: string) => CardDef | undefined): string[] {
  const errors: string[] = [];
  if (card.secret) {
    if (card.type !== 'spell') errors.push(`${card.id}: secret requires a spell`);
    if (['spell', 'battlecry', 'deathrattle'].includes(card.secret.trigger.on)) {
      errors.push(`${card.id}: secret requires an event trigger`);
    }
    if (card.secret.trigger.activeIn && (card.secret.trigger.activeIn.length !== 1
        || card.secret.trigger.activeIn[0] !== 'secret')) errors.push(`${card.id}: secret is active only in secret zone`);
    if (!card.secret.effects.length) errors.push(`${card.id}: secret requires effects`);
  }
  if (card.overload !== undefined && (!Number.isSafeInteger(card.overload) || card.overload < 0)) {
    errors.push(`${card.id}: overload must be a non-negative integer`);
  }
  if (card.tribes !== undefined && card.type !== 'minion') errors.push(`${card.id}: tribes require a minion`);
  card.auras.forEach((aura, index) => {
    if (aura.stat === 'spellAndHeroPowerMultiplier') {
      const path = `${card.id}.auras[${index}]`;
      if (aura.scope === 'source' || aura.scope.kind !== 'player') errors.push(`${path}: spellAndHeroPowerMultiplier requires player targets`);
      if (aura.op !== 'multiply' || typeof aura.value !== 'number' || !Number.isSafeInteger(aura.value) || aura.value <= 0) {
        errors.push(`${path}: spellAndHeroPowerMultiplier requires multiply and a positive safe integer`);
      }
    }
    if (aura.stat === 'healingToDamage') {
      const path = `${card.id}.auras[${index}]`;
      if (aura.scope === 'source' || aura.scope.kind !== 'player') errors.push(`${path}: healingToDamage requires player targets`);
      if (aura.op !== 'add' || typeof aura.value !== 'number' || !Number.isSafeInteger(aura.value) || aura.value <= 0) {
        errors.push(`${path}: healingToDamage requires add and a positive safe integer`);
      }
    }
    if (aura.status === undefined) return;
    const path = `${card.id}.auras[${index}]`;
    if (aura.status !== 'immune') errors.push(`${path}: status aura supports only immune`);
    if ([aura.stat, aura.op, aura.value, aura.keyword].some(value => value !== undefined)) {
      errors.push(`${path}: status aura cannot contain stat/op/value/keyword`);
    }
    if (aura.scope !== 'source' && aura.scope.kind
        && !['hero', 'minion', 'character'].includes(aura.scope.kind)) {
      errors.push(`${path}: status aura requires character targets`);
    }
  });
  const visit = (effects: readonly Effect[], path: string, context: VisitContext): void => {
    effects.forEach((effect, index) => {
      const location = `${path}[${index}]`;
      if (effect.type === 'takeControl' && (typeof effect.target === 'string'
          ? !['source', 'eventTarget'].includes(effect.target)
          : effect.target.filter.kind !== 'minion' || (effect.target.filter.zone ?? 'board') !== 'board')) {
        errors.push(`${location}: takeControl requires board minion targets`);
      }
      if (!context.chosenAllowed && 'target' in effect && typeof effect.target !== 'string'
          && (effect.target.type === 'chosen' || effect.target.type === 'chosenAndAdjacent')) {
        errors.push(`${card.id}: цель «выбранная» недоступна в ${context.trigger}; используйте случайную цель или фильтр`);
      }
      if (effect.type === 'equipWeapon' && lookup && lookup(effect.cardId)?.type !== 'weapon') {
        errors.push(`${location}: equipWeapon requires an existing weapon: ${effect.cardId}`);
      }
      if (effect.type === 'gainManaCrystal') {
        if (effect.count !== 1) errors.push(`${location}: gainManaCrystal currently requires count: 1`);
        if (effect.full !== false) errors.push(`${location}: gainManaCrystal requires full: false`);
      }
      if (effect.type === 'discard') {
        if (effect.random !== true) errors.push(`${location}: discard requires random: true`);
        if (typeof effect.count === 'number' && (!Number.isSafeInteger(effect.count) || effect.count < 0)) {
          errors.push(`${location}: discard count must be a non-negative integer`);
        }
      }
      if (effect.type === 'copyFromDeck' && typeof effect.count === 'number'
          && (!Number.isSafeInteger(effect.count) || effect.count < 0)) {
        errors.push(`${location}: copyFromDeck count must be a non-negative finite safe integer`);
      }
      const minionIds = effect.type === 'transform' ? [effect.cardId]
        : effect.type === 'summon' ? effect.pool ?? [] : [];
      if (lookup) for (const id of minionIds) {
        if (lookup(id)?.type !== 'minion') {
          errors.push(`${location}: ${effect.type} requires an existing minion: ${id}`);
        }
      }
      if (effect.type === 'chooseOne') {
        if (context.attackTrigger) errors.push(`${location}: chooseOne недоступен в ${context.attackTrigger}`);
        if (effect.options.length < 2) errors.push(`${location}: chooseOne requires at least two options`);
        effect.options.forEach((option, optionIndex) => {
          if (!option.label.trim()) errors.push(`${location}: chooseOne requires non-empty labels`);
          if (!option.effects.length) errors.push(`${location}: chooseOne requires non-empty effects`);
          visit(option.effects, `${location}.options[${optionIndex}].effects`, context);
        });
      } else if (effect.type === 'discover') {
        if (context.attackTrigger) {
          errors.push(`${card.id}: discover недоступна в ${context.attackTrigger}; используйте способность вне атаки`);
        }
        if (index !== effects.length - 1) {
          errors.push(`${location}: discover must be the last effect in its list`);
        }
        if (effect.then) {
          visit(effect.then, `${location}.then`, { ...context, trigger: 'discover.then', chosenAllowed: false });
        }
      } else if (effect.type === 'if') {
        if (effect.condition.type === 'targetDied') {
          if (!context.chosenAllowed) errors.push(`${location}: targetDied requires a spell or battlecry list`);
          if (!isSingleMinionDamage(effects[index - 1])) {
            errors.push(`${location}: targetDied must immediately follow damage to one minion in the same list`);
          }
        }
        visit(effect.then, `${location}.then`, context);
        if (effect.else) visit(effect.else, `${location}.else`, context);
      } else if (effect.type === 'addTrigger') {
        const ability = abilityContext(effect.ability);
        const nested = context.trigger === 'discover.then' ? { ...context, attackTrigger: ability.attackTrigger } : ability;
        visit(effect.ability.effects, `${location}.ability.effects`, nested);
      }
    });
  };
  if (card.secret) visit(card.secret.effects, `${card.id}.secret.effects`, abilityContext(card.secret));
  card.abilities.forEach((ability, index) => {
    visit(ability.effects, `${card.id}.abilities[${index}].effects`, abilityContext(ability));
  });
  return errors;
}
