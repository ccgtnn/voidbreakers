<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue';
import CastEffects from './CastEffects.vue';
import { preplacement, landPreplacement } from '../game/preplacement';
import { animateCast } from '../game/animateCast';
import { finishVisualPhase } from '../game/phaseAnimations';
import { animationPaused } from '../game/store';
const layer = ref<HTMLElement>();
let generation = 0, stop = () => {};
watch(() => preplacement.value?.step, async step => {
  const version = ++generation;
  stop(); stop = () => {};
  const placed = preplacement.value;
  if (!step || !placed) return;
  await nextTick();
  if (generation !== version || !layer.value?.parentElement) return;
  const animations: Animation[] = [];
  const cleanup = animateCast(layer.value.parentElement, step, !!step.reduced, animations,
    () => {}, layer.value);
  stop = finishVisualPhase(animations, () => landPreplacement(placed), cleanup, animationPaused);
}, { flush: 'sync', immediate: true });
onBeforeUnmount(() => { generation++; stop(); preplacement.value = undefined; });
</script>
<template>
  <div ref="layer" class="animation-layer" aria-hidden="true">
    <CastEffects v-if="preplacement && !preplacement.landed" :step="preplacement.step" local />
  </div>
</template>
