<script setup lang="ts">
defineProps<{ enabled: boolean }>();
defineEmits<{ end: [] }>();
</script>

<template>
  <div class="turn-timer" aria-hidden="true" />
  <button class="end-turn" type="button" :disabled="!enabled" @click="$emit('end')">Конец хода</button>
</template>

<style scoped>
.turn-timer {
  position: absolute;
  left: var(--end-turn-x);
  top: var(--timer-y);
  width: var(--end-turn-width);
  height: var(--timer-height);
  border-radius: var(--oval-radius);
  background: var(--timer-fill);
  box-shadow: var(--gold-glow);
}
.end-turn {
  position: absolute;
  left: var(--end-turn-x);
  top: var(--end-turn-y);
  width: var(--end-turn-width);
  height: var(--end-turn-height);
  padding: var(--zero);
  border: var(--frame-width) solid var(--gold-edge);
  border-radius: var(--oval-radius);
  background: var(--gold-fill);
  box-shadow: var(--gold-glow);
  opacity: var(--full-opacity);
}
</style>
