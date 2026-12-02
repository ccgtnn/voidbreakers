<script setup lang="ts">
defineProps<{ side: 'enemy' | 'player' }>();
</script>

<template>
  <div class="hand-row" :class="`side-${side}`" aria-hidden="true">
    <div v-for="card in 7" :key="card" class="card-back"><span /></div>
  </div>
</template>

<style scoped>
.hand-row {
  position: absolute;
  left: var(--hand-x);
  top: var(--hand-y);
  display: flex;
  gap: var(--hand-gap);
  transform: var(--center-x);
}
.card-back {
  display: grid;
  place-items: center;
  width: var(--card-width);
  height: var(--card-height);
  border: var(--frame-width) solid var(--side-color);
  border-radius: var(--card-radius);
  background: var(--card-fill);
  box-shadow: var(--frame-shadow);
}
.card-back span {
  width: var(--card-emblem);
  height: var(--card-emblem);
  border: var(--line-width) solid var(--side-color);
  transform: rotate(var(--diamond-angle));
}
</style>
