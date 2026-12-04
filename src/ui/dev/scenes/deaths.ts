import { setup, type EffectScene } from './setup';
export const deaths: EffectScene = {
  id: 'deaths', title: 'Несколько смертей с хрипом',
  create() {
    const { state, api, summon, spell } = setup();
    for (let i = 0; i < 3; i++) {
      const target = summon(1, 'neutral-08');
      api.damage({ kind: 'hero', player: 0 }, target, 1);
    }
    return { state, actions: [spell('mage-14')] };
  },
};
