<script setup lang="ts">
defineProps<{ side: 'enemy' | 'player'; crystals: { lit: number; dim: number; locked?: number } }>();
</script>

<template>
  <div class="mana-column" :class="`side-${side}`" :aria-label="`Мана: ${crystals.lit}`">
    <div v-for="crystal in (crystals.lit + crystals.dim + (crystals.locked ?? 0))" :key="crystal" class="mana-cell"
      :role="crystal > crystals.lit + crystals.dim ? 'img' : undefined"
      :aria-label="crystal > crystals.lit + crystals.dim ? 'Кристалл маны заблокирован Перегрузкой' : undefined">
      <span class="mana-crystal" :class="{ lit: crystal <= crystals.lit,
        locked: crystal > crystals.lit + crystals.dim }" aria-hidden="true" />
      <span v-if="crystal > crystals.lit + crystals.dim" class="mana-lock" aria-hidden="true" />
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
  position: relative;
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
.locked {
  border-color: var(--mana-locked-edge);
  background: var(--mana-locked-fill);
}
.mana-lock {
  position: absolute;
  width: var(--mana-lock-width);
  height: var(--mana-lock-height);
  border-radius: var(--mana-lock-radius);
  background: var(--mana-lock-color);
}
.mana-lock::before {
  content: '';
  position: absolute;
  left: var(--half-size);
  bottom: var(--full-size);
  transform: var(--center-x);
  width: var(--mana-lock-shackle-width);
  height: var(--mana-lock-shackle-height);
  border: var(--mana-lock-stroke) solid var(--mana-lock-color);
  border-bottom: none;
  border-radius: var(--mana-lock-shackle-radius);
}
</style>
