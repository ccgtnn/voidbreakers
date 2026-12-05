import { setup, type EffectScene } from './setup';
export const priestWave: EffectScene = {
  id: 'priest-wave', title: 'Жрец: массовая волна Canvas (проба)',
  projectileAppearance: 'priest-wave-preview',
  create() {
    const { state, api, summon, spell } = setup();
    for (let i = 0; i < 3; i++) {
      const friendly = summon(0);
      api.damage({ kind: 'hero', player: 1 }, friendly, 3);
      const enemy = summon(1, i === 0 ? 'neutral-02' : i === 1 ? 'neutral-08' : 'neutral-18');
      if (i === 1) api.damage({ kind: 'hero', player: 0 }, enemy, 1);
    }
    return { state, actions: [spell('priest-11')] };
  },
};
