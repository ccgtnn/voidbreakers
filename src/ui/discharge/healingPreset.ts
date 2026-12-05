import type { ComputedRef, InjectionKey } from 'vue';
export const HEALING_CONTROLS = {
  count: { label: 'Количество частиц', min: 0, max: 128, step: 1, unit: '' },
  size: { label: 'Размер частиц', min: .25, max: 3, step: .05, unit: '×' },
  riseSpeed: { label: 'Скорость подъёма', min: 0, max: 4, step: .05, unit: '×' },
  height: { label: 'Высота подъёма', min: 0, max: 240, step: 1, unit: 'px' },
  width: { label: 'Ширина потока', min: 0, max: 200, step: 1, unit: 'px' },
  brightness: { label: 'Яркость частиц', min: 0, max: 1, step: .05, unit: '' },
  contourBrightness: { label: 'Яркость контура', min: 0, max: 1, step: .05, unit: '' },
  contourWidth: { label: 'Толщина контура', min: .25, max: 6, step: .05, unit: 'px' },
  contourSpeed: { label: 'Скорость света по контуру', min: 0, max: 4, step: .05, unit: '×' },
} as const;
export type HealingParameter = keyof typeof HEALING_CONTROLS;
export type HealingPreset = { [K in HealingParameter]: number };
export const HEALING_PARAMETERS = Object.keys(HEALING_CONTROLS) as HealingParameter[];
export const DEFAULT_HEALING_PRESET: Readonly<HealingPreset> = Object.freeze({
  count: 32, size: 1, riseSpeed: 1, height: 100, width: 72, brightness: .7,
  contourBrightness: .45, contourWidth: 2, contourSpeed: 1,
});
export function normalizeHealingPreset(value: unknown): Readonly<HealingPreset> {
  if (!value || typeof value !== 'object') return DEFAULT_HEALING_PRESET;
  const record = value as Record<string, unknown>, result = {} as HealingPreset;
  for (const key of HEALING_PARAMETERS) {
    const number = record[key], spec = HEALING_CONTROLS[key];
    if (typeof number !== 'number' || !Number.isFinite(number)) return DEFAULT_HEALING_PRESET;
    const bounded = Math.max(spec.min, Math.min(spec.max, number));
    result[key] = Number((spec.min + Math.round((bounded - spec.min) / spec.step) * spec.step).toFixed(4));
  }
  return Object.freeze(result);
}
export const healingPresetKey: InjectionKey<ComputedRef<Readonly<HealingPreset>>> = Symbol('healingPreset');
export interface HealingCanvas extends HTMLCanvasElement { healingPreset?: Readonly<HealingPreset> }
