<script setup lang="ts">
import { computed, onMounted, ref, useId } from 'vue';
import { usePointer } from '../game/usePointer';
import { useControls } from '../game/controls';
import { controlElement, controlInput } from '../game/pointerGeometry';
import { sameRef } from '../game/interaction';
import { viewer } from '../game/store';
import CardView from './CardView.vue';
const layer = ref<HTMLElement>();
const scene = ref<HTMLElement>();
const id = useId();
onMounted(() => { scene.value = layer.value?.parentElement ?? undefined; });
const { point, origin, preview, ghost, ghostCost, arrow } = usePointer(scene);
const { available } = useControls();
const appearance = computed(() => {
  const style = layer.value && getComputedStyle(layer.value);
  const number = (name: string) => Number(style?.getPropertyValue(name));
  return { tip: number('--drag-arrow-tip-size'), blur: number('--drag-arrow-blur'),
    bend: number('--drag-arrow-bend'), ratio: number('--drag-arrow-bend-ratio'),
    radius: number('--drag-reticle-radius'), arm: number('--drag-reticle-arm'),
    gap: number('--drag-reticle-gap') };
});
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
const control = computed(() => ({ x: origin.value.x + (aim.value.end.x - origin.value.x) * appearance.value.ratio,
  y: aim.value.end.y - appearance.value.bend }));
const curve = computed(() => {
  const a = origin.value, b = aim.value.end, c = control.value;
  return `M ${a.x} ${a.y} Q ${c.x} ${c.y} ${b.x} ${b.y}`;
});
const bounds = computed(() => {
  const xs = [origin.value.x, control.value.x, aim.value.end.x];
  const ys = [origin.value.y, control.value.y, aim.value.end.y];
  const padding = appearance.value.tip + appearance.value.blur * 3;
  return { x: Math.min(...xs) - padding, y: Math.min(...ys) - padding,
    width: Math.max(...xs) - Math.min(...xs) + padding * 2,
    height: Math.max(...ys) - Math.min(...ys) + padding * 2 };
});
const crosshair = computed(() => {
  const { arm, gap } = appearance.value;
  return `M ${-arm} 0 H ${-gap} M ${gap} 0 H ${arm} M 0 ${-arm} V ${-gap} M 0 ${gap} V ${arm}`;
});
</script>

<template>
  <div ref="layer" class="pointer-layer" aria-hidden="true">
    <svg v-if="arrow" class="aim-arrow" :class="`aim-${aim.tone}`">
      <defs>
        <linearGradient :id="`${id}-gradient`" gradientUnits="userSpaceOnUse"
          :x1="origin.x" :y1="origin.y" :x2="aim.end.x" :y2="aim.end.y">
          <stop offset="0" class="aim-fade" /><stop offset="1" class="aim-bright" />
        </linearGradient>
        <filter :id="`${id}-glow`" filterUnits="userSpaceOnUse" v-bind="bounds">
          <feGaussianBlur :stdDeviation="appearance.blur" />
          <feMerge><feMergeNode /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <marker :id="`${id}-tip`" viewBox="0 0 10 10" refX="10" refY="5" markerUnits="userSpaceOnUse"
          :markerWidth="appearance.tip" :markerHeight="appearance.tip" orient="auto">
          <path class="aim-tip" d="M 0 0 L 10 5 L 0 10 L 2 5 Z" />
        </marker>
      </defs>
      <g :filter="`url(#${id}-glow)`">
        <path class="aim-body" :d="curve" :stroke="`url(#${id}-gradient)`" :marker-end="`url(#${id}-tip)`" />
        <g v-if="aim.locked" class="aim-reticle" :transform="`translate(${aim.end.x} ${aim.end.y})`">
          <circle :r="appearance.radius" /><path :d="crosshair" />
        </g>
      </g>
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
