<script setup lang="ts">
import { groupSpeed } from '../game/animationSpeed';
import { playerSettings } from '../game/playerSettings';
import { onBeforeUnmount, ref, watch } from 'vue';
import { animationBusy, animationPaused, animationStep, botPlayer, shown, mode, reducedMotion } from '../game/store';
import { ANIMATION_MS, motionFactor } from '../game/animationQueue';
import { canPresentTurnBanner, isHumanTurnStart } from '../game/structureSteps';
const props = defineProps<{ handoff: boolean }>();
const duration = ref(0);
const visible = ref(false), serial = ref(0);
let wanted = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let deadline = 0, remaining = 0, generation = 0;
function cancelTimer() { generation++; clearTimeout(timer); }
watch(animationStep, step => {
  if (!step && animationPaused.value) { cancelTimer(); visible.value = false; wanted = false; }
}, { flush: 'sync' });
function schedule() {
  if (animationPaused.value) return;
  const version = generation;
  deadline = Date.now() + remaining;
  timer = setTimeout(() => { if (version === generation) visible.value = false; }, remaining);
}
watch(animationPaused, paused => {
  if (!visible.value) return;
  if (paused) { remaining = Math.max(0, deadline - Date.now()); cancelTimer(); }
  else schedule();
}, { flush: 'sync' });
function show() {
  if (!canPresentTurnBanner(wanted, props.handoff, animationBusy.value)) return;
  wanted = false; visible.value = true; serial.value++;
  duration.value = ANIMATION_MS.banner * motionFactor(reducedMotion(), groupSpeed(playerSettings.animationSpeeds.value, 'service'));
  remaining = duration.value; schedule();
}
watch(shown, (next, before) => {
  if (next.pendingChoices.length || next.winner !== null || !mode.value) {
    cancelTimer(); visible.value = false; wanted = false; return;
  }
  const newTurn = isHumanTurnStart(next, before, botPlayer.value);
  if (!newTurn) return;
  cancelTimer(); visible.value = false; wanted = false;
  if (next.pendingChoices.length || next.winner !== null || !mode.value || next.activePlayer === botPlayer.value) return;
  wanted = true; show();
}, { flush: 'post' });
watch([() => props.handoff, animationBusy], () => show());
onBeforeUnmount(cancelTimer);
</script>
<template>
  <div v-if="visible" :key="serial" class="turn-banner" role="status"
    :style="{ '--banner-ms': duration + 'ms' }">Ваш ход</div>
</template>
