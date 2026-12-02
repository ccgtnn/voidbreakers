<script setup lang="ts">
defineProps<{ side: 'enemy' | 'player' }>();
</script>

<template>
  <div class="mana-column" :class="`side-${side}`" aria-hidden="true">
    <div v-for="crystal in 10" :key="crystal" class="mana-cell">
      <span class="mana-crystal" :class="{ lit: crystal <= 6 }" />
    </div>
  </div>
</template>

<style scoped>
.mana-column {
  position: absolute;
  left: var(--mana-x);
  top: var(--mana-y);
  display: flex;
  flex-direction: column;
  transform: var(--center-both);
  width: var(--mana-size);
  height: var(--mana-size);
}
.side-player { flex-direction: column-reverse; }
.mana-cell {
  display: grid;
  place-items: center;
  height: var(--mana-step);
  flex-shrink: 0;
  transform: translateY(var(--mana-cell-offset));
}
.side-player .mana-cell { transform: translateY(calc(-1 * var(--mana-cell-offset))); }
.mana-crystal {
  width: var(--mana-size);
  height: var(--mana-size);
  transform: rotate(var(--diamond-angle));
  border: var(--line-width) solid var(--mana-off-border);
  border-radius: var(--mana-radius);
  background: var(--mana-off);
}
.lit {
  border-color: var(--mana-edge);
  background: var(--mana-fill);
  box-shadow: var(--mana-glow);
}
</style>
