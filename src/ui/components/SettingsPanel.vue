<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { ANIMATION_GROUPS } from '../game/animationSpeed';
import { playerSettings } from '../game/playerSettings';
import { canOpenSettings } from '../game/store';
import { settingsOpen as open, setSettingsOpen } from '../game/settingsPanelState';
const { settings, setTurnTimer, animationSpeeds, setAnimationSpeed } = playerSettings;
let generation = 0;
const gear = ref<HTMLButtonElement>();
const closeButton = ref<HTMLButtonElement>();
watch(open, value => { if (!value) generation++; }, { flush: 'sync' });
async function show() {
  if (open.value || !canOpenSettings.value) return;
  setSettingsOpen(true);
  const version = ++generation;
  await nextTick();
  if (version === generation && open.value) closeButton.value?.focus();
}
function close() { setSettingsOpen(false); gear.value?.focus(); }
onBeforeUnmount(() => { generation++; setSettingsOpen(false); });
function toggle(event: Event) { setTurnTimer((event.target as HTMLInputElement).checked); }
function trap(event: KeyboardEvent) {
  if (event.key === 'Escape') { event.stopPropagation(); close(); }
  if (event.key !== 'Tab') return;
  const dialog = event.currentTarget as HTMLElement;
  const elements = Array.from(dialog.querySelectorAll<HTMLElement>('button, input'));
  const next = elements[(elements.indexOf(document.activeElement as HTMLElement)
    + (event.shiftKey ? elements.length - 1 : 1)) % elements.length];
  event.preventDefault(); next?.focus();
}
</script>

<template>
  <button ref="gear" class="settings-gear" type="button" aria-label="Настройки"
    :aria-expanded="open" :disabled="!canOpenSettings" aria-controls="player-settings" @click="show">⚙</button>
  <div v-if="open" class="settings-backdrop" @click.self="close">
    <section id="player-settings" class="settings-panel" role="dialog" aria-modal="true"
      aria-labelledby="settings-title" @keydown="trap">
      <header>
        <h2 id="settings-title">Настройки</h2>
        <button ref="closeButton" type="button" aria-label="Закрыть настройки" @click="close">✕</button>
      </header>
      <fieldset>
        <legend>Ход</legend>
        <label class="settings-row">
          <span>Таймер хода</span>
          <input type="checkbox" :checked="settings.turnTimer.enabled" @change="toggle" />
        </label>
      </fieldset>
      <fieldset>
        <legend>Анимации</legend>
        <label v-for="(label, group) in ANIMATION_GROUPS" :key="group" class="settings-row">
          <span>{{ label }}</span>
          <input type="range" min="1" max="10" step="1" :value="animationSpeeds[group]"
            :aria-valuetext="(animationSpeeds[group] / 10).toFixed(1).replace('.', ',') + '×'"
            @input="setAnimationSpeed(group, Number(($event.target as HTMLInputElement).value))" />
          <output>{{ (animationSpeeds[group] / 10).toFixed(1).replace('.', ',') }}×</output>
        </label>
      </fieldset>
    </section>
  </div>
</template>

<style scoped>
.settings-gear, .settings-panel button, .settings-row, .settings-row input {
  min-width: var(--settings-touch-size);
  min-height: var(--settings-touch-size);
}
.settings-gear {
  position: fixed;
  top: var(--settings-inset);
  right: var(--settings-inset);
  z-index: var(--settings-gear-layer);
  font: var(--game-font);
  color: var(--game-text);
  background: var(--game-overlay-fill);
  border: var(--frame-width) solid var(--gold-edge);
  border-radius: var(--settings-radius);
}
.settings-backdrop {
  position: fixed;
  inset: var(--zero);
  z-index: var(--settings-panel-layer);
  display: grid;
  place-items: center;
  padding: var(--settings-inset);
  background: var(--settings-backdrop);
}
.settings-panel {
  box-sizing: border-box;
  width: min(var(--settings-width), var(--full-size));
  padding: var(--settings-padding);
  border: var(--frame-width) solid var(--gold-edge);
  border-radius: var(--settings-radius);
  background: var(--game-overlay-fill);
  color: var(--game-text);
  font: var(--game-font);
}
header, .settings-row { display: flex; align-items: center; justify-content: space-between; gap: var(--settings-gap); }
h2 { font: inherit; }
fieldset { border: var(--zero); padding: var(--zero); margin: var(--zero); }
legend { font: var(--game-small-font); }
.settings-row input { accent-color: var(--gold-edge); cursor: pointer; }
</style>
