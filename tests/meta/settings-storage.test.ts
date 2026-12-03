import { afterEach, expect, test, vi } from 'vitest';
import { DEFAULT_SETTINGS, localStorageSettings, memorySettings, parseSettings } from '../../src/meta/index';

afterEach(() => { vi.unstubAllGlobals(); });

test('missing localStorage and throwing operations fall back without exceptions', () => {
  for (const storage of [undefined, {
    getItem() { throw new Error('private mode'); },
    setItem() { throw new Error('quota'); },
  }]) {
    vi.stubGlobal('localStorage', storage);
    const adapter = localStorageSettings();
    expect(() => adapter.save(DEFAULT_SETTINGS)).not.toThrow();
    expect(parseSettings(adapter.load())).toEqual(DEFAULT_SETTINGS);
  }
});

test('a throwing localStorage getter is caught on load and save', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, get() { throw new Error('access denied'); },
  });
  try {
    const adapter = localStorageSettings();
    expect(() => adapter.save(DEFAULT_SETTINGS)).not.toThrow();
    expect(parseSettings(adapter.load())).toEqual(DEFAULT_SETTINGS);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('localStorage round trips through JSON using the default or custom key', () => {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  });
  const settings = parseSettings({
    turnTimer: { enabled: false, turnSeconds: 90, ropeSeconds: 20 },
    animations: { speed: 'fast', reducedMotion: 'off' }, sound: { enabled: false, volume: 0.3 },
  });
  for (const key of [undefined, 'custom.settings']) {
    const adapter = localStorageSettings(key);
    expect(parseSettings(adapter.load())).toEqual(DEFAULT_SETTINGS);
    adapter.save(settings);
    expect(JSON.parse(data.get(key ?? 'voidbreakers.settings.v1')!)).toEqual(settings);
    expect(parseSettings(adapter.load())).toEqual(settings);
  }
  data.set('broken', '{bad JSON');
  expect(parseSettings(localStorageSettings('broken').load())).toEqual(DEFAULT_SETTINGS);
});

test('memory storage round trips isolated copies without sharing between instances', () => {
  const storage = memorySettings();
  const input = parseSettings({ sound: { volume: 0.1 } });
  storage.save(input);
  expect(parseSettings(storage.load())).toEqual(input);
  input.sound.volume = 1;
  const loaded = parseSettings(storage.load());
  loaded.sound.volume = 0;
  expect(parseSettings(storage.load()).sound.volume).toBe(0.1);
  expect(parseSettings(memorySettings().load())).toEqual(DEFAULT_SETTINGS);
});
