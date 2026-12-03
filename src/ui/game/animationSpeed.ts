import { shallowReadonly, shallowRef } from 'vue';

export const ANIMATION_GROUPS = {
  combat: 'Бой', effects: 'Розыгрыш и эффекты', choices: 'Добор и выборы', service: 'Служебные анимации',
} as const;
export type AnimationGroup = keyof typeof ANIMATION_GROUPS;
/** Integer tenths keep storage, normalization and range input free of float rounding. */
export type AnimationSpeeds = Readonly<Record<AnimationGroup, number>>;
export const DEFAULT_ANIMATION_SPEED = .4;
export const ANIMATION_SPEED_KEY = 'voidbreakers.animation-speed-groups.v1';
export const speedTick = (value: unknown): number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 10 ? value : 4;
export function parseAnimationSpeeds(value: unknown): AnimationSpeeds {
  const raw = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  return Object.fromEntries(Object.keys(ANIMATION_GROUPS).map(group => [group, speedTick(raw[group])])) as Record<AnimationGroup, number>;
}
export const groupSpeed = (speeds: AnimationSpeeds, group: AnimationGroup) => speeds[group] / 10;
export interface AnimationSpeedStorage { load(): unknown; save(value: AnimationSpeeds): void }
export function localAnimationSpeed(): AnimationSpeedStorage {
  return {
    load: () => JSON.parse(globalThis.localStorage.getItem(ANIMATION_SPEED_KEY) ?? 'null'),
    save: value => globalThis.localStorage.setItem(ANIMATION_SPEED_KEY, JSON.stringify(value)),
  };
}
export function createAnimationSpeed(storage: AnimationSpeedStorage = localAnimationSpeed()) {
  let saved: unknown;
  try { saved = storage.load(); } catch { /* Storage is optional. */ }
  const speeds = shallowRef(parseAnimationSpeeds(saved));
  function setAnimationSpeed(group: AnimationGroup, tick: unknown) {
    speeds.value = { ...speeds.value, [group]: speedTick(tick) };
    try { storage.save(speeds.value); } catch { /* Keep the in-memory preference. */ }
  }
  return { animationSpeeds: shallowReadonly(speeds), setAnimationSpeed };
}
