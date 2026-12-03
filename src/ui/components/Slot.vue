<script setup lang="ts">
defineProps<{ kind: 'weapon' | 'power' }>();
</script>

<template>
  <div class="hero-slot" :class="kind"><slot /></div>
</template>

<style scoped>
.hero-slot {
  position: absolute;
  top: var(--zero);
  left: var(--slot-offset);
  width: var(--slot-size);
  height: var(--slot-size);
  transform: var(--center-both);
  border: var(--frame-width) solid var(--side-color);
  border-radius: var(--slot-radius);
  background: var(--slot-fill);
  box-shadow: var(--frame-shadow);
}
.weapon { left: calc(-1 * var(--slot-offset)); }
.power {
  border-color: var(--steel-edge);
  border-radius: var(--oval-radius);
}
</style>
