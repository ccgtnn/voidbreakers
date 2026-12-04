<script setup lang="ts">
import HistoricalCharacters from './HistoricalCharacters.vue';
import HistoricalChoice from './HistoricalChoice.vue';
import StructureEffects from './StructureEffects.vue';
import BattlecryAim from './BattlecryAim.vue';
import CastEffects from './CastEffects.vue';
import MechanicEffects from './MechanicEffects.vue';
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { animationStep, animationPaused, reducedMotion, skipAnimations } from '../game/store';
import { wavePhases } from '../game/wavePhases';
import { animateStep } from '../game/animateStep';
const layer = ref<HTMLElement>();
let stop = () => {};
let generation = 0;
let animations: Animation[] = [];
function setPaused(paused: boolean) {
  animations.forEach(animation => {
    if (paused && animation.playState !== 'finished' && animation.playState !== 'idle') animation.pause();
    else if (!paused && animation.playState === 'paused') animation.play();
  });
}
watch(animationPaused, paused => {
  if (!animationStep.value) return;
  setPaused(paused);
}, { flush: 'sync' });
watch([animationStep, layer], async ([step]) => {
  const version = ++generation;
  stop(); stop = () => {}; animations = [];
  if (!step) return;
  await nextTick();
  if (version !== generation || animationStep.value !== step || !layer.value?.parentElement) return;
  stop = animateStep(layer.value.parentElement, step, reducedMotion(), animations);
  if (animationPaused.value) setPaused(true);
}, { flush: 'post', immediate: true });
function setTiming() {
  const step = animationStep.value, style = layer.value?.parentElement?.style;
  const duration = step?.duration ?? 0;
  style?.setProperty('--animation-step-ms', `${duration}ms`);
  style?.setProperty('--animation-impact-ms', `${step?.kind === 'wave' ? wavePhases(duration).aftermath : duration}ms`);
}
onMounted(setTiming);
watch(animationStep, setTiming, { flush: 'post' });
onBeforeUnmount(() => { generation++; stop(); stop = () => {}; animations = []; skipAnimations(); });
</script>
<template><div ref="layer" class="animation-layer" aria-hidden="true"><HistoricalCharacters /><HistoricalChoice /><MechanicEffects /><CastEffects /><StructureEffects /><BattlecryAim /></div></template>
<style src="../styles/animations.css" />
