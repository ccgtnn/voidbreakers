import { expect, it, vi } from 'vitest';
import { DEFAULT_HEALING_PRESET as defaults, normalizeHealingPreset, HEALING_CONTROLS, HEALING_PARAMETERS } from '../../src/ui/discharge/healingPreset';
import { copyHealingPreset, createHealingTuning, decodeHealingPreset, encodeHealingPreset, HEALING_STORAGE_KEY } from '../../src/ui/sandbox/healingTuning';
it('starts with the exact current healing preset and rejects damaged, missing, nonnumeric and unsupported saved data', () => {
  expect(defaults).toEqual({ count: 32, size: 1, riseSpeed: 1, height: 100, width: 72,
    brightness: .7, contourBrightness: .45, contourWidth: 2, contourSpeed: 1 });
  for (const text of [null, '{', 'null', '[]', '{}', '{"v":2}', JSON.stringify({ v: 1, ...defaults, riseSpeed: 'bad' })]) {
    expect(decodeHealingPreset(text)).toEqual(defaults);
  }
  expect(normalizeHealingPreset({ ...defaults, riseSpeed: Infinity })).toEqual(defaults);
  expect(normalizeHealingPreset({ ...defaults, count: NaN })).toEqual(defaults);
});
it('bounds and quantizes every finite field including the hard 128 budget', () => {
  const high = Object.fromEntries(HEALING_PARAMETERS.map(key => [key, 1e9]));
  const low = Object.fromEntries(HEALING_PARAMETERS.map(key => [key, -1e9]));
  for (const key of HEALING_PARAMETERS) {
    expect(normalizeHealingPreset(high)[key]).toBe(HEALING_CONTROLS[key].max);
    expect(normalizeHealingPreset(low)[key]).toBe(HEALING_CONTROLS[key].min);
  }
  expect(normalizeHealingPreset({ ...defaults, count: 64.4, contourSpeed: 2.63 })).toMatchObject({ count: 64, contourSpeed: 2.65 });
});
it('loads safely, persists compact versioned JSON and freezes parameters for a whole run', () => {
  let saved = encodeHealingPreset({ ...defaults, count: 64 });
  const storage = { getItem: vi.fn(() => saved), setItem: vi.fn((_: string, text: string) => { saved = text; }) };
  const tuning = createHealingTuning(storage);
  expect(storage.getItem).toHaveBeenCalledWith(HEALING_STORAGE_KEY);
  tuning.snapshot(); const first = tuning.active.value;
  tuning.update({ ...tuning.draft.value, count: 128, contourSpeed: 4 });
  expect(first.count).toBe(64); expect(Object.isFrozen(first)).toBe(true);
  expect(tuning.active.value).toBe(first);
  expect(decodeHealingPreset(saved)).toMatchObject({ count: 128, contourSpeed: 4 });
  tuning.snapshot(); expect(tuning.active.value.count).toBe(128);
  tuning.reset(); expect(tuning.draft.value).toEqual(defaults);
  expect(tuning.active.value.count).toBe(128);
  tuning.snapshot(); expect(tuning.active.value).toEqual(defaults);
  const denied = createHealingTuning({ getItem() { throw Error(); }, setItem() { throw Error(); } });
  expect(denied.draft.value).toEqual(defaults); expect(() => denied.reset()).not.toThrow();
});
it('copies exact versioned JSON and supplies identical selectable text if Clipboard is absent/rejected', async () => {
  const text = encodeHealingPreset(defaults), clipboard = { writeText: vi.fn().mockResolvedValue(undefined) };
  expect(JSON.parse(text)).toEqual({ v: 1, ...defaults }); expect(text).not.toContain('\n');
  expect(await copyHealingPreset(defaults, clipboard)).toEqual({ text, copied: true });
  expect(clipboard.writeText).toHaveBeenCalledWith(text);
  expect(await copyHealingPreset(defaults)).toEqual({ text, copied: false });
  clipboard.writeText.mockRejectedValue(Error('denied'));
  expect(await copyHealingPreset(defaults, clipboard)).toEqual({ text, copied: false });
});
