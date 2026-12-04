import { setup, type EffectScene } from './setup';
export const armor: EffectScene = {
  id: 'armor', title: 'Поглощение урона бронёй',
  create() {
    const { state, api, spell } = setup();
    api.gainArmor(1, 4);
    return { state, actions: [spell('mage-13', { kind: 'hero', player: 1 })] };
  },
};
