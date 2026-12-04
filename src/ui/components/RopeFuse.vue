<script setup lang="ts">
import { computed } from 'vue';
import type { TimerPhase } from '../game/turnTimer';
const props = defineProps<{ phase: TimerPhase; fraction: number; paused?: boolean }>();
const progress = computed(() => Math.max(0, Math.min(1, props.fraction)));
</script>

<template>
  <div v-if="phase === 'rope'" class="rope-fuse" role="status" aria-label="Время хода заканчивается"
    :data-paused="paused || undefined" :style="{ '--rope-progress': progress }">
    <div class="rope-fuse-track" aria-hidden="true" />
    <div class="rope-fuse-fill" aria-hidden="true" />
    <div class="rope-fuse-tip" aria-hidden="true">
      <span class="rope-flame" />
      <i class="rope-spark" /><i class="rope-spark" /><i class="rope-spark" />
    </div>
  </div>
</template>

<style scoped>
.rope-fuse {
  position: absolute;
  pointer-events: none;
  left: var(--table-x);
  top: calc(var(--table-y) + var(--seam-y) + var(--line-width) / 2);
  width: var(--table-width);
  height: var(--rope-band-height);
  transform: translateY(-50%);
  overflow: hidden;
}
.rope-fuse-track, .rope-fuse-fill {
  position: absolute;
  left: var(--zero);
  top: var(--half-size);
  width: var(--full-size);
  height: var(--rope-height);
  transform: translateY(-50%);
  border-radius: var(--rope-radius);
  background: var(--rope-track);
}
.rope-fuse-fill {
  width: calc(var(--full-size) * var(--rope-progress));
  background: var(--rope-fill);
}
.rope-fuse-tip {
  position: absolute;
  left: clamp(calc(var(--rope-ember-size) / 2), calc(var(--full-size) * var(--rope-progress)), calc(var(--full-size) - var(--rope-ember-size) / 2));
  top: var(--half-size);
  width: var(--rope-ember-size);
  height: var(--rope-ember-size);
  transform: var(--center-both);
  border-radius: var(--oval-radius);
  background: var(--rope-ember-fill);
  box-shadow: var(--rope-glow);
}
.rope-flame {
  position: absolute;
  left: var(--half-size);
  bottom: var(--half-size);
  width: var(--rope-flame-width);
  height: var(--rope-flame-height);
  border-radius: var(--rope-flame-radius);
  background: var(--rope-flame-fill);
  transform: var(--center-x);
  transform-origin: bottom;
  animation: rope-flicker var(--rope-flicker-time) ease-in-out infinite alternate;
}
.rope-spark {
  position: absolute;
  left: var(--half-size);
  top: var(--half-size);
  width: var(--rope-spark-size);
  height: var(--rope-spark-size);
  background: var(--rope-spark-color);
  animation: rope-spark var(--rope-spark-time) linear infinite;
}
.rope-spark:nth-of-type(2) { animation-delay: var(--rope-spark-delay); }
.rope-spark:nth-of-type(3) { animation-delay: calc(var(--rope-spark-delay) * 2); }
.rope-fuse[data-paused] .rope-flame, .rope-fuse[data-paused] .rope-spark { animation-play-state: paused; }
@keyframes rope-flicker {
  to { transform: var(--center-x) translateX(var(--rope-flame-shift)) scaleY(var(--rope-flicker-scale)); }
}
@keyframes rope-spark {
  to { transform: translate(var(--rope-spark-drift), var(--rope-spark-rise)); opacity: var(--control-hidden); }
}
@media (prefers-reduced-motion: reduce) {
  .rope-flame, .rope-spark { animation: none; }
  .rope-spark:nth-of-type(2) { transform: translate(var(--rope-flame-shift), var(--rope-spark-rise)); }
  .rope-spark:nth-of-type(3) { transform: translate(var(--rope-spark-drift), var(--rope-flame-shift)); }
}
</style>
