<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { animationStep, shownViewer } from '../game/store';
import { battlecryEndpoints } from '../game/battlecryAim';
import AimArrow from './AimArrow.vue';
const layer = ref<HTMLElement>();
const aim = ref<ReturnType<typeof battlecryEndpoints>>();
const item = computed(() => animationStep.value?.items.find(i => i.kind === 'battlecryAim'));
let generation = 0;
async function measure() {
  const version = ++generation;
  aim.value = undefined;
  await nextTick();
  const scene = layer.value?.closest<HTMLElement>('.battle-scene'), current = item.value;
  if (version !== generation || !scene || current?.kind !== 'battlecryAim' || !current.event.target) return;
  aim.value = battlecryEndpoints(scene, current.source, current.event.target);
}
onMounted(measure);
watch(animationStep, measure, { flush: 'sync' });
onBeforeUnmount(() => { generation++; });
const tone = computed(() => item.value?.event.target?.player === shownViewer.value ? 'friendly' : 'enemy');
</script>
<template>
  <div ref="layer" class="pointer-layer" aria-hidden="true">
    <AimArrow v-if="aim" v-bind="aim" :tone="tone" locked />
  </div>
</template>
