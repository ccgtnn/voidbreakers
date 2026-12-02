<script setup lang="ts">
import { computed } from 'vue';
import { statColor } from '../cards/presentation';
const props = defineProps<{
  kind: 'cost' | 'attack' | 'health' | 'durability';
  value: number;
  base: number;
  damaged?: boolean;
}>();
const labels = { cost: 'Стоимость', attack: 'Атака', health: 'Здоровье', durability: 'Прочность' };
const color = computed(() => props.damaged ? 'decreased' : statColor(props.value, props.base));
</script>

<template>
  <span class="stat-badge" :class="[`badge-${kind}`, `stat-${color}`]"
    :aria-label="`${labels[kind]}: ${value}`">
    <span>{{ value }}</span>
  </span>
</template>

<style src="../styles/stat-badge.css" />
