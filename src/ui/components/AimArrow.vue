<script setup lang="ts">
import { computed, ref, useId } from 'vue';
const props = defineProps<{ origin: { x: number; y: number }; end: { x: number; y: number };
  tone: string; locked?: boolean }>();
const element = ref<SVGElement>();
const id = useId();
const appearance = computed(() => {
  const style = element.value && getComputedStyle(element.value);
  const number = (name: string) => Number(style?.getPropertyValue(name) ?? 0);
  return { tip: number('--drag-arrow-tip-size'), blur: number('--drag-arrow-blur'),
    bend: number('--drag-arrow-bend'), ratio: number('--drag-arrow-bend-ratio'),
    radius: number('--drag-reticle-radius'), arm: number('--drag-reticle-arm'),
    gap: number('--drag-reticle-gap') };
});
const control = computed(() => ({ x: props.origin.x + (props.end.x - props.origin.x) * appearance.value.ratio,
  y: props.end.y - appearance.value.bend }));
const curve = computed(() => {
  const a = props.origin, b = props.end, c = control.value;
  return `M ${a.x} ${a.y} Q ${c.x} ${c.y} ${b.x} ${b.y}`;
});
const bounds = computed(() => {
  const xs = [props.origin.x, control.value.x, props.end.x];
  const ys = [props.origin.y, control.value.y, props.end.y];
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
    <svg ref="element" class="aim-arrow" :class="`aim-${tone}`">
      <defs>
        <linearGradient :id="`${id}-gradient`" gradientUnits="userSpaceOnUse"
          :x1="origin.x" :y1="origin.y" :x2="end.x" :y2="end.y">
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
        <g v-if="locked" class="aim-reticle" :transform="`translate(${end.x} ${end.y})`">
          <circle :r="appearance.radius" /><path :d="crosshair" />
        </g>
      </g>
    </svg>
</template>
<style src="../styles/drag.css" />
