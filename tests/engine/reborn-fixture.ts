import { definition } from './catalog';
import { ability, fixture } from './weapon-attack-fixture';
import type { Effect } from '../../src/effects/index';

const all = { type: 'all', filter: { kind: 'minion' } } as const;
export function rebornFixture() {
  const f = fixture([
    definition('noop', { type: 'spell', cost: 0 }),
    definition('reborn', { keywords: ['reborn', 'taunt'], abilities: [
      ability('battlecry', [{ type: 'gainArmor', amount: 100 }]),
      ability('deathrattle', [{ type: 'gainArmor', amount: 2 }]),
    ] }),
    definition('other', { keywords: ['reborn'] }),
    definition('filler', { abilities: [ability('deathrattle', [
      { type: 'summon', cardId: 'token', count: 7 },
    ])] }),
    definition('banner', { auras: [
      { scope: { kind: 'minion', side: 'friendly' }, stat: 'attack', op: 'add', value: 2 },
      { scope: { kind: 'minion', side: 'friendly' }, stat: 'health', op: 'add', value: 2 },
    ] }),
    ...Object.entries<Effect[]>( {
      kill: [{ type: 'destroy', target: all }],
      silence: [{ type: 'addStatus', target: all, status: 'silenced', duration: 'permanent' }],
    }).map(([id, effects]) => definition(id, { type: 'spell', cost: 0, abilities: [ability('spell', effects)] })),
  ]);
  return f;
}
