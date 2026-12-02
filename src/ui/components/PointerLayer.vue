<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { usePointer } from '../game/usePointer';
import CardView from './CardView.vue';
const layer = ref<HTMLElement>();
const scene = ref<HTMLElement>();
onMounted(() => { scene.value = layer.value?.parentElement ?? undefined; });
const { point, origin, preview, ghost, ghostCost, arrow } = usePointer(scene);
const curve = computed(() => {
  const a = origin.value, b = point.value;
  return `M ${a.x} ${a.y} Q ${a.x + (b.x - a.x) * .25} ${b.y - 80} ${b.x} ${b.y}`;
});
</script>

<template>
  <div ref="layer" class="pointer-layer" aria-hidden="true">
    <svg v-if="arrow" class="aim-arrow">
      <defs><marker id="aim-tip" viewBox="0 0 10 10" refX="8" refY="5"
        markerWidth="5" markerHeight="5" orient="auto-start-reverse">
        <path d="M 0 0 L 10 5 L 0 10 z" />
      </marker></defs>
      <path :d="curve" marker-end="url(#aim-tip)" />
    </svg>
    <div v-if="ghost && !arrow" class="drag-ghost" :style="{ left: point.x + 'px', top: point.y + 'px' }">
      <CardView :card="ghost" :cost="ghostCost" />
    </div>
  </div>
  <Teleport to="body">
    <div v-if="preview" class="held-preview" aria-hidden="true">
      <CardView :card="preview.card" :cost="preview.cost" />
    </div>
  </Teleport>
</template>

<style src="../styles/drag.css" />
