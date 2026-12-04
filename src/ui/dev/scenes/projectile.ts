import { setup, type EffectScene } from './setup';
export const projectile: EffectScene = {
  id: 'projectile', title: 'Одиночный снаряд в существо',
  create() {
    const { state, summon, spell } = setup();
    const target = summon(1);
    return { state, actions: [spell('mage-13', target)] };
  },
};
