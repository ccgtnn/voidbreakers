<script setup lang="ts">
import { computed } from 'vue';
import { statColor } from '../cards/presentation';
const props = defineProps<{
  kind: 'cost' | 'attack' | 'health' | 'durability';
  value: number;
  overlay?: number;
  base: number;
  damaged?: boolean;
}>();
const labels = { cost: 'Стоимость', attack: 'Атака', health: 'Здоровье', durability: 'Прочность' };
const color = computed(() => {
  const value = props.overlay ?? props.value;
  if (props.kind === 'cost') return statColor(props.base, value);
  return props.damaged ? 'decreased' : statColor(value, props.base);
});
</script>

<template>
  <span class="stat-badge" :class="[`badge-${kind}`, `stat-${color}`, { 'has-stat-overlay': overlay !== undefined }]"
    :aria-label="`${labels[kind]}: ${overlay ?? value}`">
    <span class="stat-original">{{ value }}</span>
    <span v-if="overlay !== undefined" class="stat-overlay">{{ overlay }}</span>
  </span>
</template>

<style src="../styles/stat-badge.css" />
