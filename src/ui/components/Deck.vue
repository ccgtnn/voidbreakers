<script setup lang="ts">
defineProps<{ side: 'enemy' | 'player'; count: number; playerId: number }>();
</script>

<template>
  <div :data-deck="playerId" class="deck" :class="`side-${side}`" :aria-label="`В колоде: ${count}`"><strong>{{ count }}</strong></div>
</template>

<style scoped>
.deck {
  position: absolute;
  left: var(--deck-x);
  top: var(--deck-y);
  display: grid;
  place-items: center;
  width: var(--deck-width);
  height: var(--deck-height);
  border: var(--frame-width) solid var(--side-color);
  border-radius: var(--card-radius);
  background: var(--card-fill);
  box-shadow: var(--deck-shadow);
}
.deck span {
  width: var(--deck-emblem);
  height: var(--deck-emblem);
  border: var(--frame-width) double var(--side-color);
  transform: rotate(var(--diamond-angle));
}
</style>
