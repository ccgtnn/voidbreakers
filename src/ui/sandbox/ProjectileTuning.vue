<script setup lang="ts">
import { useTuningCopy, tuningClipboard } from './tuningCopy';
import { PROJECTILE_CONTROLS, PROJECTILE_PARAMETERS, type ProjectileParameter, type ProjectilePreset } from '../game/priestProjectilePreset';
import { copyProjectilePreset } from './projectileTuning';
const props = defineProps<{ preset: ProjectilePreset }>();
const emit = defineEmits<{ update: [value: ProjectilePreset]; repeat: []; reset: [] }>();
const { fallback, message, text, copy, invalidate } = useTuningCopy(() => copyProjectilePreset(props.preset, tuningClipboard()));
function change(key: ProjectileParameter, event: Event) {
  emit('update', { ...props.preset, [key]: Number((event.target as HTMLInputElement).value) });
  invalidate();
}
function reset() { invalidate(); emit('reset'); }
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
<style scoped src="./tuning.css" />
