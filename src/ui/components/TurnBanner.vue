<script setup lang="ts">
import { groupSpeed } from '../game/animationSpeed';
import { playerSettings } from '../game/playerSettings';
import { onBeforeUnmount, ref, watch } from 'vue';
import { animationBusy, botPlayer, shown, mode, reducedMotion } from '../game/store';
import { ANIMATION_MS, motionFactor } from '../game/animationQueue';
import { canPresentTurnBanner, isHumanTurnStart } from '../game/structureSteps';
const props = defineProps<{ handoff: boolean }>();
const duration = ref(0);
const visible = ref(false), serial = ref(0);
let wanted = false;
let timer: ReturnType<typeof setTimeout> | undefined;
function show() {
  if (!canPresentTurnBanner(wanted, props.handoff, animationBusy.value)) return;
  wanted = false; visible.value = true; serial.value++;
  duration.value = ANIMATION_MS.banner * motionFactor(reducedMotion(), groupSpeed(playerSettings.animationSpeeds.value, 'service'));
  timer = setTimeout(() => { visible.value = false; }, duration.value);
}
watch(shown, (next, before) => {
  if (next.pendingChoices.length || next.winner !== null || !mode.value) {
    clearTimeout(timer); visible.value = false; wanted = false; return;
  }
  const newTurn = isHumanTurnStart(next, before, botPlayer.value);
  if (!newTurn) return;
  clearTimeout(timer); visible.value = false; wanted = false;
  if (next.pendingChoices.length || next.winner !== null || !mode.value || next.activePlayer === botPlayer.value) return;
  wanted = true; show();
}, { flush: 'post' });
watch([() => props.handoff, animationBusy], () => show());
onBeforeUnmount(() => clearTimeout(timer));
</script>
<template>
  <div v-if="visible" :key="serial" class="turn-banner" role="status"
    :style="{ '--banner-ms': duration + 'ms' }">Ваш ход</div>
</template>
