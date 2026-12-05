<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref } from 'vue';
import { PROJECTILE_CONTROLS, PROJECTILE_PARAMETERS, type ProjectileParameter, type ProjectilePreset } from '../game/priestProjectilePreset';
import { copyProjectilePreset } from './projectileTuning';
const props = defineProps<{ preset: ProjectilePreset }>();
const emit = defineEmits<{ update: [value: ProjectilePreset]; repeat: []; reset: [] }>();
const fallback = ref(''), message = ref(''), text = ref<HTMLTextAreaElement>();
let generation = 0;
function change(key: ProjectileParameter, event: Event) {
  emit('update', { ...props.preset, [key]: Number((event.target as HTMLInputElement).value) });
  generation++; fallback.value = ''; message.value = '';
}
async function copy() {
  const version = ++generation;
  let clipboard: Clipboard | undefined;
  try { clipboard = navigator.clipboard; } catch { /* Use selectable JSON. */ }
  const result = await copyProjectilePreset(props.preset, clipboard);
  if (version !== generation) return;
  fallback.value = result.copied ? '' : result.text;
  message.value = result.copied ? 'Настройки скопированы' : 'Выделите и скопируйте JSON';
  await nextTick();
  if (version === generation) text.value?.select();
}
function reset() { generation++; fallback.value = ''; message.value = ''; emit('reset'); }
onBeforeUnmount(() => { generation++; });
</script>
<template>
  <details class="projectile-tuning" open>
    <summary>Настройка снаряда</summary>
    <p>Изменения применяются к следующему запуску.</p>
    <div class="projectile-sliders">
      <label v-for="key in PROJECTILE_PARAMETERS" :key="key" :for="`projectile-${key}`">
        <span>{{ PROJECTILE_CONTROLS[key].label }}: <output>{{ preset[key] }} {{ PROJECTILE_CONTROLS[key].unit }}</output></span>
        <input :id="`projectile-${key}`" type="range" :min="PROJECTILE_CONTROLS[key].min" :max="PROJECTILE_CONTROLS[key].max"
          :step="PROJECTILE_CONTROLS[key].step" :value="preset[key]" @input="change(key, $event)">
      </label>
    </div>
    <div class="sandbox-buttons">
      <button type="button" @click="emit('repeat')">Повторить</button>
      <button type="button" @click="reset">Сбросить настройки</button>
      <button type="button" @click="copy">Скопировать настройки</button>
    </div>
    <span role="status">{{ message }}</span>
    <textarea v-if="fallback" ref="text" readonly :value="fallback" aria-label="JSON настроек снаряда"
      @focus="($event.target as HTMLTextAreaElement).select()" />
  </details>
</template>
<style scoped>
.projectile-tuning { max-height: calc(var(--scene-height) * .5); overflow: auto; width: calc(var(--scene-width) * .6); white-space: normal; }
.projectile-tuning p { margin: var(--settings-gap) 0; }
.projectile-sliders { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--settings-gap); }
.projectile-sliders label { display: flex; flex-direction: column; align-items: stretch; }
.projectile-sliders input, textarea { width: 100%; box-sizing: border-box; }
.projectile-sliders input { min-height: var(--settings-touch-size); }
textarea { font: inherit; }
.projectile-tuning .sandbox-buttons { flex-wrap: wrap; margin-top: var(--settings-gap); }
</style>
