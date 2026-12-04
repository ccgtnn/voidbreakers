<script setup lang="ts">
import type { TimerPhase } from '../game/turnTimer';
defineProps<{ phase: TimerPhase; fraction: number }>();
</script>

<template>
  <div v-if="phase === 'rope'" class="rope-fuse" role="status" aria-label="Время хода заканчивается">
    <div class="rope-fuse-fill" :style="{ transform: `scaleX(${fraction})` }" />
  </div>
</template>

<style scoped>
.rope-fuse {
  position: absolute;
  pointer-events: none;
  left: var(--rope-x);
  top: var(--rope-y);
  width: var(--rope-width);
  height: var(--rope-height);
  transform: var(--center-both);
  border-radius: var(--rope-radius);
  background: var(--rope-track);
  overflow: hidden;
}
.rope-fuse-fill {
  width: var(--full-size);
  height: var(--full-size);
  transform-origin: left center;
  background: var(--rope-fill);
  box-shadow: var(--rope-glow);
}
</style>
