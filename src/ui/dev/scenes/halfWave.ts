import { setup, type EffectScene } from './setup';
export const halfWave: EffectScene = {
  id: 'half-wave', title: 'Массовый урон по одной половине',
  create() {
    const { state, summon, spell } = setup();
    for (let i = 0; i < 3; i++) summon(1);
    return { state, actions: [spell('mage-14')] };
  },
};
