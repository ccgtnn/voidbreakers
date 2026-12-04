import { definition } from './catalog';
import { fixture as healingFixture } from './healing-to-damage-fixture';

export const stat = 'spellAndHeroPowerMultiplier';
export const aura = { scope: { kind: 'player', side: 'friendly' }, stat, op: 'multiply', value: 2 } as const;
export function fixture() {
  const f = healingFixture();
  f.catalog.set('amplifier', definition('amplifier', { attack: 1, health: 4, auras: [aura] }));
  return f;
}
