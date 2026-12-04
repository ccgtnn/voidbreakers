import { keywordText } from './keywords';
import type { Aura } from '../types/cards';
import { sameData } from './effects';
import { filterText } from './targets';
import { modificationText, setStatText, valueText } from './values';
import { sentence } from './words';

export function describeAuras(auras: readonly Aura[]): string[] {
  const parts: string[] = [];
  for (let i = 0; i < auras.length; i++) {
    const aura = auras[i]!;
    const next = auras[i + 1];
    const condition = aura.condition === 'whileDamaged' ? 'Пока это существо ранено, '
      : aura.condition === 'opponentTurn' ? 'Во время хода противника ' : '';
    if (aura.stat === 'spellAndHeroPowerMultiplier' && aura.op === 'multiply' && aura.value === 2
        && aura.scope !== 'source' && aura.scope.kind === 'player' && aura.scope.side === 'friendly'
        && Object.keys(aura.scope).length === 2) {
      parts.push(sentence(`${condition}удваивает урон и исцеление от ваших заклинаний и силы героя`));
      continue;
    }
    if (aura.stat === 'healingToDamage' && aura.op === 'add' && typeof aura.value === 'number'
        && aura.value > 0 && aura.scope !== 'source' && aura.scope.kind === 'player'
        && Object.keys(aura.scope).length === 2 && aura.scope.side === 'friendly') {
      parts.push(sentence(`${condition}ваши карты и сила героя, восстанавливающие здоровье, вместо этого наносят урон`));
      continue;
    }
    const singular = aura.scope === 'source' || (aura.status !== undefined && aura.scope.kind === 'hero'
      && (aura.scope.side === 'friendly' || aura.scope.side === 'enemy'));
    const subject = aura.scope === 'source' ? 'это существо' : filterText(aura.scope, 'nominative', !singular);
    if (aura.status !== undefined) {
      parts.push(sentence(`${condition}${subject} ${singular ? 'обладает' : 'обладают'} Неуязвимостью`));
      continue;
    }
    const verb = aura.scope === 'source' ? 'получает' : 'получают';
    if (aura.keyword !== undefined) {
      parts.push(sentence(`${condition}${subject} ${aura.scope === 'source' ? 'обладает' : 'обладают'} ${keywordText(aura.keyword, true)}`));
      continue;
    }
    if (aura.stat === 'cost' && aura.op === 'add' && typeof aura.value === 'number' && aura.value < 0) {
      // Hand is implicit for a continuous spell cost modifier; other zones stay explicit.
      const scope = aura.scope === 'source' ? 'source' : { ...aura.scope };
      if (scope !== 'source' && scope.kind === 'card' && scope.zone === 'hand' && scope.cardType === 'spell') delete scope.zone;
      const who = scope === 'source' ? 'это существо' : filterText(scope, 'nominative', true);
      const floor = next?.stat === 'cost' && next.op === 'max' && sameData(aura.scope, next.scope)
        && aura.condition === next.condition;
      parts.push(sentence(`${condition}${who} ${scope === 'source' ? 'стоит' : 'стоят'} на ${Math.abs(aura.value)} меньше${floor ? ` (но не меньше ${valueText(next.value)})` : ''}`));
      if (floor) i++;
    } else {
      const who = aura.scope === 'source' && aura.condition === 'opponentTurn' ? ''
        : aura.scope === 'source' && aura.condition === 'whileDamaged' ? 'оно ' : `${subject} `;
      if (aura.op === 'add') {
        parts.push(sentence(`${condition}${who}${verb} ${modificationText(aura.stat, aura.op, aura.value)}`));
      } else {
        const scope = aura.scope === 'source' ? 'этого существа' : filterText(aura.scope, 'genitive', true);
        const effect = aura.op === 'set' ? setStatText(aura.stat, scope, aura.value)
          : `у ${scope} ${modificationText(aura.stat, aura.op, aura.value)}`;
        parts.push(sentence(`${condition}${effect}`));
      }
    }
  }
  return parts;
}
