<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { calculateSceneScale, isPortrait, selectBattleLayout, type BattleLayout } from '../layout';
import Hero from './Hero.vue';
import BoardShowcase from './BoardShowcase.vue';
import HandRow from './HandRow.vue';
import ManaColumn from './ManaColumn.vue';
import Deck from './Deck.vue';
import EndTurnButton from './EndTurnButton.vue';
import TurnLog from './TurnLog.vue';

const layout = ref<BattleLayout>('desktop');
const showRotationOverlay = ref(false);
const scene = ref<HTMLElement>();

async function resizeScene() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  layout.value = selectBattleLayout(width, height, isTouch);
  showRotationOverlay.value = isTouch && isPortrait(width, height);
  await nextTick();
  if (!scene.value) return;
  const styles = getComputedStyle(scene.value);
  const scale = calculateSceneScale(
    width, height,
    parseFloat(styles.getPropertyValue('--scene-width')),
    parseFloat(styles.getPropertyValue('--scene-height')),
  );
  scene.value.style.setProperty('--scene-scale', String(scale));
}

onMounted(() => {
  void resizeScene();
  window.addEventListener('resize', resizeScene);
  window.addEventListener('orientationchange', resizeScene);
});
onBeforeUnmount(() => {
  window.removeEventListener('resize', resizeScene);
  window.removeEventListener('orientationchange', resizeScene);
});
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
      <BoardShowcase />
      <EndTurnButton />
    </div>
    <div v-if="showRotationOverlay" class="rotation-overlay" role="status">
      <span class="rotation-icon" aria-hidden="true">↻</span>
      <p>Поверните телефон горизонтально</p>
    </div>
  </main>
</template>
