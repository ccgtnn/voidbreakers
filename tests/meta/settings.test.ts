import { expect, test } from 'vitest';
import { DEFAULT_SETTINGS, migrateSettings, parseSettings, updateSettings } from '../../src/meta/index';

test('garbage and invalid field types use defaults', () => {
  for (const raw of [null, undefined, false, 42, 'garbage', [], Symbol(), {
    turnTimer: { enabled: 'yes', turnSeconds: '90', ropeSeconds: NaN },
    animations: { speed: 'slow', reducedMotion: true },
    sound: { enabled: 0, volume: Infinity }, version: 'old',
  }]) expect(parseSettings(raw)).toEqual(DEFAULT_SETTINGS);
});

test('partial and older schemas retain valid fields, discarding unknown fields', () => {
  const raw = { version: 0, extra: true, sound: { volume: 0.2, extra: true } };
  expect(migrateSettings(raw, 0)).toBe(raw);
  expect(parseSettings(raw)).toEqual({ ...DEFAULT_SETTINGS, sound: { enabled: true, volume: 0.2 } });
  expect(parseSettings({ version: 99 }).version).toBe(1);
});

test('throwing getters and proxies never escape parsing', () => {
  const throwing = new Proxy({}, { getOwnPropertyDescriptor() { throw new Error('denied'); } });
  const revoked = Proxy.revocable({}, {});
  revoked.revoke();
  for (const raw of [throwing, revoked.proxy, {
    get sound() { throw new Error('denied'); }, turnTimer: throwing,
  }]) expect(parseSettings(raw)).toEqual(DEFAULT_SETTINGS);
});

test.each([
  [0, 0, -1, 30, 5, 0],
  [999, 999, 2, 180, 30, 1],
  [30, 30, 0.4, 30, 25, 0.4],
  [35, 100, 0.7, 35, 30, 0.7],
  [75.5, 10.5, 0.25, 75.5, 10.5, 0.25],
])('clamps timer %s, rope %s and volume %s', (turn, rope, volume, expectedTurn, expectedRope, expectedVolume) => {
  const result = parseSettings({ turnTimer: { turnSeconds: turn, ropeSeconds: rope }, sound: { volume } });
  expect(result.turnTimer).toEqual({ enabled: true, turnSeconds: expectedTurn, ropeSeconds: expectedRope });
  expect(result.sound.volume).toBe(expectedVolume);
});

test('updates merge deeply, validate dependent ranges and preserve inputs', () => {
  const current = parseSettings({
    turnTimer: { ropeSeconds: 30 }, animations: { speed: 'fast', reducedMotion: 'on' },
  });
  const before = structuredClone(current);
  const patch = { turnTimer: { turnSeconds: 30 }, sound: { volume: -1 } };
  const result = updateSettings(current, patch);
  expect(result.turnTimer).toEqual({ enabled: true, turnSeconds: 30, ropeSeconds: 25 });
  expect(result.animations).toEqual(current.animations);
  expect(result.sound).toEqual({ enabled: true, volume: 0 });
  expect(current).toEqual(before);
  expect(patch).toEqual({ turnTimer: { turnSeconds: 30 }, sound: { volume: -1 } });
  expect(updateSettings(current, { sound: { volume: NaN } }).sound.volume).toBe(0.7);
});

test('parsed settings and defaults never share mutable sections', () => {
  const first = parseSettings(null);
  first.turnTimer.enabled = false;
  first.animations.speed = 'fast';
  first.sound.volume = 0;
  expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
  expect(DEFAULT_SETTINGS.turnTimer.enabled).toBe(true);
});
