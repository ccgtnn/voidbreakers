import { parseSettings } from './settings';
import type { Settings } from './settings';

export interface SettingsStorage {
  load(): unknown;
  save(value: Settings): void;
}

export function localStorageSettings(key = 'voidbreakers.settings.v1'): SettingsStorage {
  return {
    load() {
      try {
        return JSON.parse(globalThis.localStorage.getItem(key) ?? 'null') as unknown;
      } catch {
        return parseSettings(null);
      }
    },
    save(value) {
      try {
        globalThis.localStorage.setItem(key, JSON.stringify(parseSettings(value)));
      } catch {
        // Storage is optional: private mode, missing API or quota must not stop play.
      }
    },
  };
}

export function memorySettings(): SettingsStorage {
  let value = parseSettings(null);
  return {
    load: () => parseSettings(value),
    save: (next) => { value = parseSettings(next); },
  };
}
