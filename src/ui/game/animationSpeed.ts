import { shallowReadonly, shallowRef } from 'vue';

export type AnimationSpeed = .5 | .75 | 1;
export const DEFAULT_ANIMATION_SPEED: AnimationSpeed = .75;
export const ANIMATION_SPEED_KEY = 'voidbreakers.animation-speed.v1';
export function parseAnimationSpeed(value: unknown): AnimationSpeed {
  return value === .5 || value === .75 || value === 1 ? value : DEFAULT_ANIMATION_SPEED;
}
export interface AnimationSpeedStorage { load(): unknown; save(value: AnimationSpeed): void }
export function localAnimationSpeed(): AnimationSpeedStorage {
  return {
    load: () => JSON.parse(globalThis.localStorage.getItem(ANIMATION_SPEED_KEY) ?? 'null'),
    save: value => globalThis.localStorage.setItem(ANIMATION_SPEED_KEY, JSON.stringify(value)),
  };
}
export function createAnimationSpeed(storage: AnimationSpeedStorage = localAnimationSpeed()) {
  let saved: unknown;
  try { saved = storage.load(); } catch { /* Storage is optional. */ }
  const speed = shallowRef(parseAnimationSpeed(saved));
  function setAnimationSpeed(value: unknown) {
    speed.value = parseAnimationSpeed(value);
    try { storage.save(speed.value); } catch { /* Keep the in-memory preference. */ }
  }
  return { animationSpeed: shallowReadonly(speed), setAnimationSpeed };
}
