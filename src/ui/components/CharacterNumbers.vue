<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import type { EntityRef } from '../../effects/index';
import { lastEvents } from '../game/store';
import { characterNumbers } from '../game/feedback';
const props = defineProps<{ character: EntityRef }>();
const numbers = ref<(ReturnType<typeof characterNumbers>[number] & { id: number })[]>([]);
const timers = new Set<ReturnType<typeof setTimeout>>();
let nextId = 0;
watch(lastEvents, events => {
  const batch = characterNumbers(events, props.character).map(n => ({ ...n, id: nextId++ }));
  numbers.value.push(...batch);
  const timer = setTimeout(() => {
    numbers.value = numbers.value.filter(n => !batch.some(item => item.id === n.id));
    timers.delete(timer);
  }, 1000);
  timers.add(timer);
}, { flush: 'sync' });
onBeforeUnmount(() => timers.forEach(clearTimeout));
</script>
<template>
  <span class="character-numbers" aria-live="polite">
    <strong v-for="(number, index) in numbers" :key="number.id" class="floating-number"
      :class="{ healing: number.healing }" :style="{ '--number-order': index }">{{ number.text }}</strong>
  </span>
</template>
