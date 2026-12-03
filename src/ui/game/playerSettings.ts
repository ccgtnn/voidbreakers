import { createAnimationSpeed } from './animationSpeed';
import { shallowReadonly, shallowRef } from 'vue';
import { DEFAULT_SETTINGS, localStorageSettings, parseSettings, updateSettings,
  type SettingsStorage } from '../../meta/index';

export function createPlayerSettings(storage: SettingsStorage = localStorageSettings()) {
  const current = shallowRef(parseSettings(storage.load() ?? DEFAULT_SETTINGS));
  function setTurnTimer(enabled: boolean) {
    current.value = updateSettings(current.value, { turnTimer: { enabled } });
    storage.save(current.value);
  }
  return { settings: shallowReadonly(current), setTurnTimer, ...createAnimationSpeed() };
}
export const playerSettings = createPlayerSettings();
