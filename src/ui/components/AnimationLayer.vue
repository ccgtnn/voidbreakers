<script setup lang="ts">
import StructureEffects from './StructureEffects.vue';
import CastEffects from './CastEffects.vue';
import MechanicEffects from './MechanicEffects.vue';
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { animationStep, reducedMotion, skipAnimations } from '../game/store';
import { animateStep } from '../game/animateStep';
const layer = ref<HTMLElement>();
let stop = () => {};
let generation = 0;
watch([animationStep, layer], async ([step]) => {
  const version = ++generation;
  stop();
  if (!step) return;
  await nextTick();
  if (version !== generation || !layer.value?.parentElement) return;
  stop = animateStep(layer.value.parentElement, step, reducedMotion());
}, { flush: 'post', immediate: true });
onMounted(() => { layer.value?.parentElement?.style.setProperty('--animation-step-ms', `${animationStep.value?.duration ?? 0}ms`); });
watch(animationStep, step => {
  layer.value?.parentElement?.style.setProperty('--animation-step-ms', `${step?.duration ?? 0}ms`);
}, { flush: 'post' });
onBeforeUnmount(() => { generation++; stop(); skipAnimations(); });
</script>
<template><div ref="layer" class="animation-layer" aria-hidden="true"><MechanicEffects /><CastEffects /><StructureEffects /></div></template>
<style src="../styles/animations.css" />
