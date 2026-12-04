import { setup, type EffectScene } from './setup';
export const fullWave: EffectScene = {
  id: 'full-wave', title: 'Массовый урон по обеим половинам',
  create() {
    const { state, summon, spell } = setup();
    for (let i = 0; i < 3; i++) { summon(0); summon(1); }
    return { state, actions: [spell('warrior-03')] };
  },
};
