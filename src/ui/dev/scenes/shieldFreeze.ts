import { setup, type EffectScene } from './setup';
export const shieldFreeze: EffectScene = {
  id: 'shield-freeze', title: 'Щит и заморозка',
  create() {
    const { state, summon, spell } = setup();
    const target = summon(1, 'neutral-02');
    return { state, actions: [spell('mage-06', target), spell('mage-02', target)] };
  },
};
