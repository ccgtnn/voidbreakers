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
  <section class="projectile-tuning" aria-labelledby="projectile-tuning-title">
    <header class="tuning-actions">
      <h2 id="projectile-tuning-title">Настройка снаряда</h2>
      <button type="button" @click="emit('repeat')">Повторить</button>
    </header>
    <div class="tuning-body">
    <p>Изменения применяются к следующему запуску.</p>
    <div class="projectile-sliders">
      <label v-for="key in PROJECTILE_PARAMETERS" :key="key" :for="`projectile-${key}`">
        <span>{{ PROJECTILE_CONTROLS[key].label }}: <output>{{ preset[key] }} {{ PROJECTILE_CONTROLS[key].unit }}</output></span>
        <input :id="`projectile-${key}`" type="range" :min="PROJECTILE_CONTROLS[key].min" :max="PROJECTILE_CONTROLS[key].max"
          :step="PROJECTILE_CONTROLS[key].step" :value="preset[key]" @input="change(key, $event)">
      </label>
    </div>
    <div class="sandbox-buttons">
      <button type="button" @click="reset">Сбросить настройки</button>
      <button type="button" @click="copy">Скопировать настройки</button>
    </div>
    <span role="status">{{ message }}</span>
    <textarea v-if="fallback" ref="text" readonly :value="fallback" aria-label="JSON настроек снаряда"
      @focus="($event.target as HTMLTextAreaElement).select()" />
    </div>
  </section>
</template>
<style scoped>
.projectile-tuning { display: grid; grid-template-rows: auto minmax(0, 1fr); height: 100%; min-width: 0; }
.tuning-actions { display: flex; align-items: center; justify-content: space-between; gap: var(--sandbox-gap); padding: var(--sandbox-gap); }
h2 { font: inherit; font-weight: bold; margin: 0; }
.tuning-body { overflow-y: auto; overflow-x: hidden; min-width: 0; padding: var(--sandbox-gap); }
.projectile-tuning p { margin: 0 0 var(--sandbox-gap); }
.projectile-sliders { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sandbox-gap); }
.projectile-sliders label { display: flex; flex-direction: column; align-items: stretch; min-width: 0; }
.projectile-sliders input, textarea { width: 100%; min-width: 0; box-sizing: border-box; }
.projectile-sliders input { min-height: var(--sandbox-control-height); margin: 0; }
textarea { font: inherit; }
.projectile-tuning .sandbox-buttons { flex-wrap: wrap; margin-top: var(--sandbox-gap); }
</style>
