<script setup lang="ts">
import Slot from './Slot.vue';
defineProps<{ side: 'enemy' | 'player' }>();
</script>

<template>
  <div class="hero-group" :class="`side-${side}`" aria-hidden="true">
    <Slot kind="weapon" />
    <div class="hero-portrait" />
    <Slot kind="power" />
  </div>
</template>

<style scoped>
.hero-group {
  position: absolute;
  left: var(--hero-x);
  top: var(--hero-y);
}
.hero-portrait {
  position: absolute;
  width: var(--hero-width);
  height: var(--hero-height);
  transform: var(--center-both);
  border: var(--frame-width) solid var(--side-color);
  border-radius: var(--oval-radius);
  background: var(--portrait-fill);
  box-shadow: var(--frame-shadow);
}
</style>
