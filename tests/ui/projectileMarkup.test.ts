import { expect, it, vi } from 'vitest';
import { createSSRApp, h, shallowRef } from 'vue';
import { renderToString } from 'vue/server-renderer';
import MechanicEffects from '../../src/ui/components/MechanicEffects.vue';
import { animationStep } from '../../src/ui/game/store';
import type { SpellElement } from '../../src/ui/game/vfx';

vi.mock('../../src/ui/game/store', () => ({ animationArrived: { value: [] },
  animationCompletedSteps: shallowRef([]), animationStep: shallowRef(), shown: shallowRef(), shownViewer: shallowRef(0),
  heroes: [{ class: 'mage' }, { class: 'warlock' }],
}));
it.each(['frost', 'arcane', 'fire', 'shadow', 'heal', 'physical', 'armor'] as SpellElement[])(
  '%s renders fixed markup with source class on both sides', async element => {
    for (const player of [0, 1] as const) {
      // The production export is readonly; the mock owns its writable ref.
      Object.assign(animationStep, { value: { kind: 'projectile', duration: 350, items: [{ kind: 'projectile', element,
        event: { type: 'cardPlayed', player, card: { cardId: 'mage-06', instanceId: 1 }, target: { kind: 'hero', player: 1 } } }] } });
      const markup = await renderToString(createSSRApp({ render: () => h(MechanicEffects) }));
      expect(markup).toContain(`class-${player === 0 ? 'mage' : 'warlock'}`);
      expect(markup).toContain('aria-hidden="true"');
      expect(markup).toContain(`element-${element}`);
      expect(markup.match(/<(?:div|span|i)(?=[\s>])/g)).toHaveLength(13);
      expect(markup.match(/class="projectile-particle"/g)).toHaveLength(4);
      expect(markup).not.toContain('mechanic-shard');
    }
  });
