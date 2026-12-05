import { setup, type EffectScene } from './setup';
export const priestHealing: EffectScene = {
  id: 'priest-healing', title: 'Жрец: лечебный поток',
  create() {
    const { state, api, summon, spell } = setup();
    const target = summon(0);
    api.damage({ kind: 'hero', player: 1 }, target, 3);
    return { state, actions: [spell('priest-11')] };
  },
};
