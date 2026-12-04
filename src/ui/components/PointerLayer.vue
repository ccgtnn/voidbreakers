<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { usePointer } from '../game/usePointer';
import { useControls } from '../game/controls';
import { controlElement, controlInput } from '../game/pointerGeometry';
import { sameRef } from '../game/interaction';
import { viewer } from '../game/store';
import CardView from './CardView.vue';
import AimArrow from './AimArrow.vue';
const layer = ref<HTMLElement>();
const scene = ref<HTMLElement>();
onMounted(() => { scene.value = layer.value?.parentElement ?? undefined; });
const { point, origin, preview, ghost, ghostCost, arrow } = usePointer(scene);
const { available } = useControls();
const aim = computed(() => {
  const end = point.value;
  if (!arrow.value || !scene.value) return { end, tone: 'neutral', locked: false };
  const rect = scene.value.getBoundingClientRect(), scale = rect.width / scene.value.clientWidth;
  const element = controlElement(document.elementFromPoint(rect.left + end.x * scale, rect.top + end.y * scale));
  const input = controlInput(element);
  if (input?.kind !== 'character' || !element) return { end, tone: 'neutral', locked: false };
  if (!available.value.targets.some(ref => sameRef(ref, input.ref))) return { end, tone: 'invalid', locked: false };
  const target = element.getBoundingClientRect();
  return { end: { x: (target.left + target.width / 2 - rect.left) / scale,
    y: (target.top + target.height / 2 - rect.top) / scale },
    tone: input.ref.player === viewer.value ? 'friendly' : 'enemy', locked: true };
});
</script>

<template>
  <div ref="layer" class="pointer-layer" aria-hidden="true">
    <AimArrow v-if="arrow" :origin="origin" :end="aim.end" :tone="aim.tone" :locked="aim.locked" />
    <div v-if="ghost && !arrow" class="drag-ghost" :style="{ left: point.x + 'px', top: point.y + 'px' }">
      <CardView :card="ghost" v-bind="ghostCost === undefined ? {} : { cost: ghostCost }" />
    </div>
  </div>
  <Teleport to="body">
    <div v-if="preview" class="held-preview" aria-hidden="true">
      <CardView :card="preview.card" v-bind="preview.cost === undefined ? {} : { cost: preview.cost }" />
    </div>
  </Teleport>
</template>

<style src="../styles/drag.css" />
