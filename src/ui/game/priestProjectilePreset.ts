/** Preview-only format. Scales are relative to the approved #149 preset. */
export const PROJECTILE_CONTROLS = {
  coreScale: { label: 'Масштаб ядра', min: .1, max: 3, step: .05, value: 1, unit: '×' },
  glowScale: { label: 'Масштаб свечения', min: .1, max: 3, step: .05, value: 1, unit: '×' },
  trailCount: { label: 'Частицы следа', min: 0, max: 256, step: 1, value: 48, unit: '' },
  particleSize: { label: 'Радиус частиц', min: .25, max: 6, step: .05, value: 1.7, unit: 'px' },
  lifetime: { label: 'Время жизни частиц', min: .1, max: 2, step: .01, value: .82, unit: 'полёта' },
  backwardSpeed: { label: 'Разлёт назад', min: 0, max: 200, step: 1, value: 0, unit: 'px/полёт' },
  spread: { label: 'Доп. боковой разброс', min: 0, max: 80, step: 1, value: 0, unit: 'px' },
  ribbons: { label: 'Волокнистые шлейфы', min: 1, max: 5, step: 1, value: 1, unit: '' },
  ribbonThickness: { label: 'Толщина шлейфов', min: .1, max: 2, step: .05, value: 1, unit: '×' },
  ribbonLength: { label: 'Длина шлейфов', min: .25, max: 3, step: .05, value: 1, unit: '×' },
  bend: { label: 'Изгиб траектории', min: -2, max: 2, step: .05, value: 1, unit: '×' },
} as const;
export type ProjectileParameter = keyof typeof PROJECTILE_CONTROLS;
export type ProjectilePreset = { [K in ProjectileParameter]: number };
export const PROJECTILE_PARAMETERS = Object.keys(PROJECTILE_CONTROLS) as ProjectileParameter[];
export const DEFAULT_PROJECTILE_PRESET: Readonly<ProjectilePreset> = Object.freeze(Object.fromEntries(
  PROJECTILE_PARAMETERS.map(key => [key, PROJECTILE_CONTROLS[key].value])) as ProjectilePreset);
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
