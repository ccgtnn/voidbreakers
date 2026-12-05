import { ref, shallowRef } from 'vue';
import { DEFAULT_PROJECTILE_PRESET, normalizeProjectilePreset, type ProjectilePreset } from '../game/priestProjectilePreset';
export const PROJECTILE_STORAGE_KEY = 'voidbreakers.priest-projectile.v1';
type StorageAccess = Pick<Storage, 'getItem' | 'setItem'>;
export function encodeProjectilePreset(preset: Readonly<ProjectilePreset>) {
  return JSON.stringify({ v: 1, ...normalizeProjectilePreset(preset) });
}
export function decodeProjectilePreset(text: string | null) {
  try {
    const value: unknown = JSON.parse(text ?? 'null');
    return value && typeof value === 'object' && 'v' in value && value.v === 1
      ? normalizeProjectilePreset(value) : DEFAULT_PROJECTILE_PRESET;
  } catch { return DEFAULT_PROJECTILE_PRESET; }
}
export async function copyProjectilePreset(preset: Readonly<ProjectilePreset>, clipboard?: Pick<Clipboard, 'writeText'>) {
  const text = encodeProjectilePreset(preset);
  try {
    if (!clipboard) return { text, copied: false };
    await clipboard.writeText(text);
    return { text, copied: true };
  } catch { return { text, copied: false }; }
}
/** Local to one sandbox mount. Draft changes never mutate an active playback snapshot. */
export function createProjectileTuning(storage?: StorageAccess) {
  const draft = ref<ProjectilePreset>({ ...DEFAULT_PROJECTILE_PRESET });
  try { draft.value = { ...decodeProjectilePreset(storage?.getItem(PROJECTILE_STORAGE_KEY) ?? null) }; } catch { /* Storage denied. */ }
  const active = shallowRef<Readonly<ProjectilePreset>>(DEFAULT_PROJECTILE_PRESET);
  function update(value: ProjectilePreset) {
    draft.value = { ...normalizeProjectilePreset(value) };
    try { storage?.setItem(PROJECTILE_STORAGE_KEY, encodeProjectilePreset(draft.value)); } catch { /* Keep editing in memory. */ }
  }
  function snapshot() { active.value = normalizeProjectilePreset({ ...draft.value }); }
  function reset() { update({ ...DEFAULT_PROJECTILE_PRESET }); }
  return { draft, active, update, snapshot, reset };
}
export function projectileStorage(): StorageAccess | undefined {
  try { return globalThis.localStorage; } catch { return undefined; }
}
