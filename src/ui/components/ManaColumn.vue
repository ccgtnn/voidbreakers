<script setup lang="ts">
defineProps<{ side: 'enemy' | 'player'; crystals: { lit: number; dim: number } }>();
</script>

<template>
  <div class="mana-column" :class="`side-${side}`" :aria-label="`Мана: ${crystals.lit}`">
    <div v-for="crystal in (crystals.lit + crystals.dim)" :key="crystal" class="mana-cell">
      <span class="mana-crystal" :class="{ lit: crystal <= crystals.lit }" />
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
