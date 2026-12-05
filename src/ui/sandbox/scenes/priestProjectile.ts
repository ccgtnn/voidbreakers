import { setup, type EffectScene } from './setup';

export const priestProjectile: EffectScene = {
  id: 'priest-projectile', title: 'Жрец: волокнистый снаряд (проба)',
  projectileAppearance: 'priest-preview',
  create() {
    const { state, summon, spell } = setup();
    const target = summon(1);
    return { state, actions: [spell('priest-02', target)] };
  },
};
