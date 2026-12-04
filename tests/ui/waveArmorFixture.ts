import { expect, vi } from 'vitest';
import { createCatalog } from '../../src/content/index';
import { createCardInstance, createEffectApi, createMatchState, dispatch } from '../../src/engine/index';
import type { CardDef } from '../../src/effects/index';
import type { AnimationStep } from '../../src/ui/game/animationQueue';

export const armorSpell: CardDef = { ...createCatalog().get('mage-14')!, id: 'ui-wave-armor-regression', cost: 1,
  abilities: [{ trigger: { on: 'spell' }, effects: [
    { type: 'damage', target: { type: 'all', filter: { side: 'enemy', kind: 'character' } }, amount: 2 },
  ] }],
};
export const armorCatalog = new Map([...createCatalog(), [armorSpell.id, armorSpell] as const]);
export function armorWave(armor: number) {
  const before = createMatchState(); before.turn = 3;
  before.players[0].manaCrystals = 10; before.players[1].hero.armor = armor;
  const api = createEffectApi(before, armorCatalog, []);
  for (let i = 0; i < 2; i++) api.summon(1, 'neutral-18');
  const card = createCardInstance(before.nextInstanceId++, armorSpell.id);
  before.players[0].hand.push(card);
  const result = dispatch(before, { type: 'playCard', player: 0, instanceId: card.instanceId }, armorCatalog);
  expect(result.error).toBeUndefined();
  return { before, ...result };
}
export function armorScene(step: AnimationStep) {
  const calls: { name: string; frames: Keyframe[]; duration: number; delay: number; cancel: ReturnType<typeof vi.fn> }[] = [];
  const node = (name: string) => ({
    style: {},
    getBoundingClientRect: () => ({ left: 500, top: 300, width: 60, height: 60 }),
    animate: (frames: Keyframe[], options: { duration: number; delay?: number }) => {
      const timer = setTimeout(() => {}, options.duration + (options.delay ?? 0));
      const cancel = vi.fn(() => clearTimeout(timer));
      calls.push({ name, frames, duration: options.duration, delay: options.delay ?? 0, cancel });
      return { cancel };
    },
  });
  const badge = node('badge'), shards = Array.from({ length: 6 }, (_, i) => node(`shard-${i}`));
  const effect = { ...node('effect'), querySelectorAll: () => step.kind === 'wave' ? [] : shards };
  const index = step.items.findIndex(i => i.kind === 'armorHit');
  const scene = { clientWidth: 1920, clientHeight: 1080, style: { setProperty: vi.fn() },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1920, height: 1080 }),
    querySelector: (s: string) => s === `[data-cast="${index}"]` ? effect : s.includes('.hero-armor') ? badge : null,
  };
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '10' }));
  return { scene: scene as unknown as HTMLElement, calls };
}
