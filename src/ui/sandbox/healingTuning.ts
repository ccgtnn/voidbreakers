import { ref, shallowRef } from 'vue';
import { DEFAULT_HEALING_PRESET, normalizeHealingPreset, type HealingPreset } from '../discharge/healingPreset';
export const HEALING_STORAGE_KEY = 'voidbreakers.priest-healing.v1';
type StorageAccess = Pick<Storage, 'getItem' | 'setItem'>;
export function encodeHealingPreset(preset: Readonly<HealingPreset>) {
  return JSON.stringify({ v: 1, ...normalizeHealingPreset(preset) });
}
export function decodeHealingPreset(text: string | null) {
  try {
    const value: unknown = JSON.parse(text ?? 'null');
    return value && typeof value === 'object' && 'v' in value && value.v === 1
      ? normalizeHealingPreset(value) : DEFAULT_HEALING_PRESET;
  } catch { return DEFAULT_HEALING_PRESET; }
}
export async function copyHealingPreset(preset: Readonly<HealingPreset>, clipboard?: Pick<Clipboard, 'writeText'>) {
  const text = encodeHealingPreset(preset);
  try {
    if (!clipboard) return { text, copied: false };
    await clipboard.writeText(text);
    return { text, copied: true };
  } catch { return { text, copied: false }; }
}
/** Local to one sandbox mount. Draft changes never mutate an active playback snapshot. */
export function createHealingTuning(storage?: StorageAccess) {
  const draft = ref<HealingPreset>({ ...DEFAULT_HEALING_PRESET });
  try { draft.value = { ...decodeHealingPreset(storage?.getItem(HEALING_STORAGE_KEY) ?? null) }; } catch { /* Storage denied. */ }
  const active = shallowRef<Readonly<HealingPreset>>(DEFAULT_HEALING_PRESET);
  function update(value: HealingPreset) {
    draft.value = { ...normalizeHealingPreset(value) };
    try { storage?.setItem(HEALING_STORAGE_KEY, encodeHealingPreset(draft.value)); } catch { /* Keep editing in memory. */ }
  }
  function snapshot() { active.value = normalizeHealingPreset({ ...draft.value }); }
  function reset() { update({ ...DEFAULT_HEALING_PRESET }); }
  return { draft, active, update, snapshot, reset };
}
