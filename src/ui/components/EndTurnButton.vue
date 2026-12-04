<script setup lang="ts">
defineProps<{ enabled: boolean; botBusy?: boolean; onlyEnd?: boolean }>();
defineEmits<{ end: [] }>();
</script>

<template>
  <div v-if="botBusy" class="bot-turn-label" role="status">Ход соперника…</div>
  <button class="end-turn" :class="{ 'only-end': onlyEnd && enabled }" type="button" :disabled="!enabled" @click="$emit('end')"><span>Конец хода</span></button>
</template>

<style scoped>
.bot-turn-label {
  position: absolute;
  left: var(--end-turn-x);
  top: calc(var(--end-turn-y) - var(--bot-turn-label-gap));
  width: var(--end-turn-width);
  color: var(--game-text);
  font: var(--game-small-font);
  text-align: center;
}
.end-turn {
  position: absolute;
  left: var(--end-turn-x);
  top: var(--end-turn-y);
  width: var(--end-turn-width);
  height: var(--end-turn-height);
  padding: var(--zero);
  min-width: calc(var(--end-turn-touch-size) / var(--scene-scale));
  min-height: calc(var(--end-turn-touch-size) / var(--scene-scale));
  border: none;
  background: transparent;
  color: var(--end-turn-text);
  font: var(--end-turn-font);
  white-space: nowrap;
  cursor: pointer;
  touch-action: manipulation;
  filter: var(--end-turn-glow);
  opacity: var(--full-opacity);
}
.end-turn::before, .end-turn::after {
  content: '';
  position: absolute;
  inset: var(--zero);
  clip-path: var(--end-turn-shape);
  background: var(--end-turn-edge);
  pointer-events: none;
}
.end-turn::after {
  inset: var(--frame-width);
  background: var(--end-turn-fill);
}
.end-turn > span { position: relative; z-index: var(--rotation-layer); }
.end-turn.only-end { --end-turn-edge: var(--gold-edge); }
.end-turn:enabled:active { transform: translateY(var(--end-turn-press-shift)); }
.end-turn:enabled:active::after { background: var(--end-turn-pressed-fill); }
.end-turn:disabled { opacity: var(--game-dim); filter: none; cursor: default; }
.end-turn:focus-visible {
  outline: var(--end-turn-focus-width) solid var(--end-turn-focus);
  outline-offset: var(--end-turn-focus-width);
}
</style>
