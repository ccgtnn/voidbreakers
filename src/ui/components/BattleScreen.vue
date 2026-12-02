<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { calculateSceneScale, selectBattleLayout, type BattleLayout } from '../layout';
import Hero from './Hero.vue';
import HandRow from './HandRow.vue';
import ManaColumn from './ManaColumn.vue';
import Deck from './Deck.vue';
import EndTurnButton from './EndTurnButton.vue';
import TurnLog from './TurnLog.vue';

const layout = ref<BattleLayout>('desktop');
const scene = ref<HTMLElement>();

async function resizeScene() {
  layout.value = selectBattleLayout(window.innerWidth, window.innerHeight);
  await nextTick();
  if (!scene.value) return;
  const styles = getComputedStyle(scene.value);
  const scale = calculateSceneScale(
    window.innerWidth, window.innerHeight,
    parseFloat(styles.getPropertyValue('--scene-width')),
    parseFloat(styles.getPropertyValue('--scene-height')),
  );
  scene.value.style.setProperty('--scene-scale', String(scale));
}

onMounted(() => {
  void resizeScene();
  window.addEventListener('resize', resizeScene);
});
onBeforeUnmount(() => window.removeEventListener('resize', resizeScene));
</script>

<template>
  <main class="battle-viewport" aria-label="Поле боя">
    <div ref="scene" class="battle-scene" :data-layout="layout">
      <div class="battle-table" aria-hidden="true"><span class="battle-rift" /></div>
      <button class="battle-menu" type="button" disabled aria-label="Меню">
        <span /><span /><span />
      </button>
      <TurnLog />
      <template v-for="side in (['enemy', 'player'] as const)" :key="side">
        <Hero :side="side" />
        <HandRow :side="side" />
        <Deck :side="side" />
        <ManaColumn :side="side" />
      </template>
      <EndTurnButton />
    </div>
  </main>
</template>
