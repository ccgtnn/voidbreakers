/** Shared priest-02/panel format. Scale units remain relative to #149. */
export const PROJECTILE_CONTROLS = {
  coreScale: { label: 'Масштаб ядра', min: .1, max: 3, step: .05, unit: '×' },
  glowScale: { label: 'Масштаб свечения', min: .1, max: 3, step: .05, unit: '×' },
  trailCount: { label: 'Частицы следа', min: 0, max: 256, step: 1, unit: '' },
  particleSize: { label: 'Радиус частиц', min: .25, max: 6, step: .05, unit: 'px' },
  lifetime: { label: 'Время жизни частиц', min: .1, max: 2, step: .01, unit: 'полёта' },
  backwardSpeed: { label: 'Разлёт назад', min: 0, max: 200, step: 1, unit: 'px/полёт' },
  spread: { label: 'Доп. боковой разброс', min: 0, max: 80, step: 1, unit: 'px' },
  ribbons: { label: 'Волокнистые шлейфы', min: 1, max: 5, step: 1, unit: '' },
  ribbonThickness: { label: 'Толщина шлейфов', min: .1, max: 2, step: .05, unit: '×' },
  ribbonLength: { label: 'Длина шлейфов', min: .25, max: 3, step: .05, unit: '×' },
  bend: { label: 'Изгиб траектории', min: -2, max: 2, step: .05, unit: '×' },
} as const;
export type ProjectileParameter = keyof typeof PROJECTILE_CONTROLS;
export type ProjectilePreset = { [K in ProjectileParameter]: number };
export const PROJECTILE_PARAMETERS = Object.keys(PROJECTILE_CONTROLS) as ProjectileParameter[];
/** Approved by the user on 05.12.2026; JSON format v1 is owned by the exporter. */
export const PRIEST_RAY_PRESET: Readonly<ProjectilePreset> = Object.freeze({
  coreScale: .45, glowScale: .65, trailCount: 92, particleSize: 1.55, lifetime: .43,
  backwardSpeed: 63, spread: 38, ribbons: 2, ribbonThickness: .7, ribbonLength: .9, bend: .55,
});
export const DEFAULT_PROJECTILE_PRESET = PRIEST_RAY_PRESET;
/** Invalid/missing fields reject the entire payload; valid numbers are clamped and quantized. */
export function normalizeProjectilePreset(value: unknown): Readonly<ProjectilePreset> {
  if (!value || typeof value !== 'object') return DEFAULT_PROJECTILE_PRESET;
  const record = value as Record<string, unknown>, result = {} as ProjectilePreset;
  for (const key of PROJECTILE_PARAMETERS) {
    const number = record[key], spec = PROJECTILE_CONTROLS[key];
    if (typeof number !== 'number' || !Number.isFinite(number)) return DEFAULT_PROJECTILE_PRESET;
    const bounded = Math.max(spec.min, Math.min(spec.max, number));
    result[key] = Number((spec.min + Math.round((bounded - spec.min) / spec.step) * spec.step).toFixed(4));
  }
  return Object.freeze(result);
}
export interface PriestPreviewCanvas extends HTMLCanvasElement { projectilePreset?: Readonly<ProjectilePreset> }
