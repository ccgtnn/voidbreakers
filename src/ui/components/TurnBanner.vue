<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import { botPlayer, shown, mode, reducedMotion } from '../game/store';
import { ANIMATION_MS, motionFactor } from '../game/animationQueue';
const props = defineProps<{ handoff: boolean }>();
const visible = ref(false), serial = ref(0);
let wanted = false;
let timer: ReturnType<typeof setTimeout> | undefined;
function show() {
  if (!wanted || props.handoff) return;
  wanted = false; visible.value = true; serial.value++;
  timer = setTimeout(() => { visible.value = false; }, ANIMATION_MS.banner * motionFactor(reducedMotion()));
}
watch(shown, (next, before) => {
  if (next.pendingChoices.length || next.winner !== null || !mode.value) {
    clearTimeout(timer); visible.value = false; wanted = false; return;
  }
  const newTurn = next.turn !== before.turn
    || (before.pendingChoices.some(c => c.kind === 'mulligan') && !next.pendingChoices.length);
  if (!newTurn) return;
  clearTimeout(timer); visible.value = false; wanted = false;
  if (next.pendingChoices.length || next.winner !== null || !mode.value || next.activePlayer === botPlayer.value) return;
  wanted = true; show();
}, { flush: 'post' });
watch(() => props.handoff, () => show());
onBeforeUnmount(() => clearTimeout(timer));
</script>
<template>
  <div v-if="visible" :key="serial" class="turn-banner" role="status"
    :style="{ '--banner-ms': ANIMATION_MS.banner * motionFactor(reducedMotion()) + 'ms' }">Ваш ход</div>
</template>
