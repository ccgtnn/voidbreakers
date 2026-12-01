import type { CardDef } from './types/cards';
import type { Effect } from './types/effects';

/** Validate list-local suspension points, including deferred ability/choice continuations. */
export function validateCard(card: CardDef): string[] {
  const errors: string[] = [];
  const visit = (effects: readonly Effect[], path: string): void => {
    effects.forEach((effect, index) => {
      const location = `${path}[${index}]`;
      if (effect.type === 'discover') {
        if (index !== effects.length - 1) {
          errors.push(`${location}: discover must be the last effect in its list`);
        }
        if (effect.then) visit(effect.then, `${location}.then`);
      } else if (effect.type === 'if') {
        visit(effect.then, `${location}.then`);
        if (effect.else) visit(effect.else, `${location}.else`);
      } else if (effect.type === 'addTrigger') {
        visit(effect.ability.effects, `${location}.ability.effects`);
      }
    });
  };
  card.abilities.forEach((ability, index) => visit(ability.effects, `${card.id}.abilities[${index}].effects`));
  return errors;
}
