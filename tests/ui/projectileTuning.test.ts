import { expect, it, vi } from 'vitest';
import { DEFAULT_PROJECTILE_PRESET as defaults, normalizeProjectilePreset, PROJECTILE_CONTROLS, PROJECTILE_PARAMETERS } from '../../src/ui/game/priestProjectilePreset';
import { copyProjectilePreset, createProjectileTuning, decodeProjectilePreset, encodeProjectilePreset, PROJECTILE_STORAGE_KEY } from '../../src/ui/sandbox/projectileTuning';
it('starts with the exact approved priest-02 preset and rejects damaged, missing, nonnumeric and unsupported saved data', () => {
  expect(defaults).toEqual({ coreScale: .45, glowScale: .65, trailCount: 92, particleSize: 1.55, lifetime: .43,
    backwardSpeed: 63, spread: 38, ribbons: 2, ribbonThickness: .7, ribbonLength: .9, bend: .55 });
  for (const text of [null, '{', 'null', '[]', '{}', '{"v":2}', JSON.stringify({ v: 1, ...defaults, lifetime: 'bad' })]) {
    expect(decodeProjectilePreset(text)).toEqual(defaults);
  }
  expect(normalizeProjectilePreset({ ...defaults, lifetime: Infinity })).toEqual(defaults);
  expect(normalizeProjectilePreset({ ...defaults, trailCount: NaN })).toEqual(defaults);
});
it('bounds and quantizes every finite field including the hard 256/5 budgets', () => {
  const high = Object.fromEntries(PROJECTILE_PARAMETERS.map(key => [key, 1e9]));
  const low = Object.fromEntries(PROJECTILE_PARAMETERS.map(key => [key, -1e9]));
  for (const key of PROJECTILE_PARAMETERS) {
    expect(normalizeProjectilePreset(high)[key]).toBe(PROJECTILE_CONTROLS[key].max);
    expect(normalizeProjectilePreset(low)[key]).toBe(PROJECTILE_CONTROLS[key].min);
  }
  expect(normalizeProjectilePreset({ ...defaults, trailCount: 144.4, ribbons: 2.6 })).toMatchObject({ trailCount: 144, ribbons: 3 });
});
it('loads safely, persists compact versioned JSON and freezes parameters for a whole run', () => {
  let saved = encodeProjectilePreset({ ...defaults, trailCount: 144 });
  const storage = { getItem: vi.fn(() => saved), setItem: vi.fn((_: string, text: string) => { saved = text; }) };
  const tuning = createProjectileTuning(storage);
  expect(storage.getItem).toHaveBeenCalledWith(PROJECTILE_STORAGE_KEY);
  tuning.snapshot(); const first = tuning.active.value;
  tuning.update({ ...tuning.draft.value, trailCount: 256, ribbons: 5 });
  expect(first.trailCount).toBe(144); expect(Object.isFrozen(first)).toBe(true);
  expect(tuning.active.value).toBe(first);
  expect(decodeProjectilePreset(saved)).toMatchObject({ trailCount: 256, ribbons: 5 });
  tuning.snapshot(); expect(tuning.active.value.trailCount).toBe(256);
  tuning.reset(); expect(tuning.draft.value).toEqual(defaults);
  expect(tuning.active.value.trailCount).toBe(256);
  tuning.snapshot(); expect(tuning.active.value).toEqual(defaults);
  const denied = createProjectileTuning({ getItem() { throw Error(); }, setItem() { throw Error(); } });
  expect(denied.draft.value).toEqual(defaults); expect(() => denied.reset()).not.toThrow();
});
it('copies exact versioned JSON and supplies identical selectable text if Clipboard is absent/rejected', async () => {
  const text = encodeProjectilePreset(defaults), clipboard = { writeText: vi.fn().mockResolvedValue(undefined) };
  expect(JSON.parse(text)).toEqual({ v: 1, ...defaults }); expect(text).not.toContain('\n');
  expect(await copyProjectilePreset(defaults, clipboard)).toEqual({ text, copied: true });
  expect(clipboard.writeText).toHaveBeenCalledWith(text);
  expect(await copyProjectilePreset(defaults)).toEqual({ text, copied: false });
  clipboard.writeText.mockRejectedValue(Error('denied'));
  expect(await copyProjectilePreset(defaults, clipboard)).toEqual({ text, copied: false });
});

it('exports the exact approved v1 JSON and keeps valid earlier user settings without writes on load', () => {
  const approved = '{"v":1,"coreScale":0.45,"glowScale":0.65,"trailCount":92,"particleSize":1.55,"lifetime":0.43,"backwardSpeed":63,"spread":38,"ribbons":2,"ribbonThickness":0.7,"ribbonLength":0.9,"bend":0.55}';
  expect(encodeProjectilePreset(defaults)).toBe(approved);
  expect(normalizeProjectilePreset(defaults)).toEqual(defaults);
  const earlier = { coreScale: 1, glowScale: 1, trailCount: 48, particleSize: 1.7, lifetime: .82,
    backwardSpeed: 0, spread: 0, ribbons: 1, ribbonThickness: 1, ribbonLength: 1, bend: 1 };
  const storage = { getItem: () => JSON.stringify({ v: 1, ...earlier }), setItem: vi.fn() };
  const tuning = createProjectileTuning(storage);
  expect(tuning.draft.value).toEqual(earlier); expect(storage.setItem).not.toHaveBeenCalled();
  tuning.snapshot(); expect(tuning.active.value).toEqual(earlier);
  tuning.reset(); expect(tuning.draft.value).toEqual(defaults);
});
