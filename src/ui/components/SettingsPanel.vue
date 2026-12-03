<script setup lang="ts">
import { nextTick, ref } from 'vue';
import { playerSettings } from '../game/playerSettings';
const { settings, setTurnTimer, animationSpeed, setAnimationSpeed } = playerSettings;
const open = ref(false);
const gear = ref<HTMLButtonElement>();
const closeButton = ref<HTMLButtonElement>();
async function show() { open.value = true; await nextTick(); closeButton.value?.focus(); }
function close() { open.value = false; gear.value?.focus(); }
function toggle(event: Event) { setTurnTimer((event.target as HTMLInputElement).checked); }
function trap(event: KeyboardEvent) {
  if (event.key === 'Escape') { event.stopPropagation(); close(); }
  if (event.key !== 'Tab') return;
  const dialog = event.currentTarget as HTMLElement;
  const elements = [...dialog.querySelectorAll<HTMLElement>('button, input, select')];
  const next = elements[(elements.indexOf(document.activeElement as HTMLElement)
    + (event.shiftKey ? elements.length - 1 : 1)) % elements.length];
  event.preventDefault(); next?.focus();
}
</script>

<template>
  <button ref="gear" class="settings-gear" type="button" aria-label="Настройки"
    :aria-expanded="open" aria-controls="player-settings" @click="show">⚙</button>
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
        <label class="settings-row">
          <span>Скорость анимаций</span>
          <select :value="animationSpeed" @change="setAnimationSpeed(Number(($event.target as HTMLSelectElement).value))">
            <option :value="0.5">0,5×</option>
            <option :value="0.75">0,75×</option>
            <option :value="1">1×</option>
          </select>
        </label>
      </fieldset>
    </section>
  </div>
</template>

<style scoped>
.settings-gear, .settings-panel button, .settings-row, .settings-row input, .settings-row select {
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
.settings-row select {
  color: var(--game-text); background: var(--game-overlay-fill);
  border: var(--frame-width) solid var(--gold-edge); border-radius: var(--settings-radius);
  font: var(--game-font);
}
</style>
