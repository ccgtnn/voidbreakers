<script setup lang="ts">
import { computed } from 'vue';
import type { EntityRef } from '../../effects/index';
import { animationStep } from '../game/store';
import { characterNumbers } from '../game/feedback';
const props = defineProps<{ character: EntityRef }>();
const numbers = computed(() => characterNumbers(animationStep.value?.items
  .filter(item => item.kind === 'impact').map(item => item.event) ?? [], props.character));
</script>
<template>
  <span class="character-numbers" aria-live="polite">
    <strong v-for="number in numbers" :key="number.index" class="damage-splat"
      :class="{ healing: number.healing }"
      :style="{ '--splat-scale': 1 + Math.min(Number(number.text.slice(1)), 20) * .04 }">{{ number.text }}</strong>
  </span>
</template>
