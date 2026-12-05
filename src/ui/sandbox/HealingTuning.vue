<script setup lang="ts">
import { useTuningCopy, tuningClipboard } from './tuningCopy';
import { HEALING_CONTROLS, HEALING_PARAMETERS, type HealingParameter, type HealingPreset } from '../discharge/healingPreset';
import { copyHealingPreset } from './healingTuning';
const props = defineProps<{ preset: HealingPreset }>();
const emit = defineEmits<{ update: [value: HealingPreset]; repeat: []; reset: [] }>();
const { fallback, message, text, copy, invalidate } = useTuningCopy(() => copyHealingPreset(props.preset, tuningClipboard()));
function change(key: HealingParameter, event: Event) {
  emit('update', { ...props.preset, [key]: Number((event.target as HTMLInputElement).value) });
  invalidate();
}
function reset() { invalidate(); emit('reset'); }
</script>
<template>
  <section class="projectile-tuning" aria-labelledby="healing-tuning-title">
    <header class="tuning-actions">
      <h2 id="healing-tuning-title">Настройка лечения</h2>
      <button type="button" @click="emit('repeat')">Повторить</button>
    </header>
    <div class="tuning-body">
    <p>Изменения применяются к следующему запуску.</p>
    <div class="projectile-sliders">
      <label v-for="key in HEALING_PARAMETERS" :key="key" :for="`healing-${key}`">
        <span>{{ HEALING_CONTROLS[key].label }}: <output>{{ preset[key] }} {{ HEALING_CONTROLS[key].unit }}</output></span>
        <input :id="`healing-${key}`" type="range" :min="HEALING_CONTROLS[key].min" :max="HEALING_CONTROLS[key].max"
          :step="HEALING_CONTROLS[key].step" :value="preset[key]" @input="change(key, $event)">
      </label>
    </div>
    <div class="sandbox-buttons">
      <button type="button" @click="reset">Сбросить настройки</button>
      <button type="button" @click="copy">Скопировать настройки</button>
    </div>
    <span role="status">{{ message }}</span>
    <textarea v-if="fallback" ref="text" readonly :value="fallback" aria-label="JSON настроек лечения"
      @focus="($event.target as HTMLTextAreaElement).select()" />
    </div>
  </section>
</template>
<style scoped src="./tuning.css" />
