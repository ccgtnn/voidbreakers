<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { calculateSceneScale, isPortrait, selectBattleLayout, type BattleLayout } from '../layout';
import Hero from './Hero.vue';
import BoardRow from './BoardRow.vue';
import MatchOverlays from './MatchOverlays.vue';
import { match, viewer, actions, recentEvents, lastError, heroes, act, newHotSeatMatch } from '../game/store';
import { battleSides, canEndTurn } from '../game/view';
import HandRow from './HandRow.vue';
import ManaColumn from './ManaColumn.vue';
import Deck from './Deck.vue';
import EndTurnButton from './EndTurnButton.vue';
import TurnLog from './TurnLog.vue';

newHotSeatMatch();
const handoff = ref(true);
watch(viewer, () => { handoff.value = true; }, { flush: 'sync' });
const sides = computed(() => battleSides(match.value, actions.value, heroes));
const canEnd = computed(() => canEndTurn(actions.value));
const hideHand = computed(() => handoff.value || match.value.pendingChoices.length > 0);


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
      <TurnLog :events="recentEvents" />
      <template v-for="entry in sides" :key="`${viewer}-${entry.side}`">
        <Hero :side="entry.side" :player="entry.player" :hero="entry.hero" />
        <HandRow v-if="!hideHand" :side="entry.side" :cards="entry.hand" :count="entry.player.hand.length" />
        <Deck :side="entry.side" :count="entry.player.deck.length" />
        <ManaColumn :side="entry.side" :crystals="entry.mana" />
        <BoardRow :side="entry.side" :minions="entry.board" />
      </template>
      <EndTurnButton :enabled="canEnd && !handoff" @end="act({ type: 'endTurn', player: viewer })" />
    </div>
    <MatchOverlays :handoff="handoff" @ready="handoff = false" />
    <div v-if="lastError" class="game-toast" role="alert">{{ lastError }}</div>
    <div v-if="showRotationOverlay" class="rotation-overlay" role="status">
      <span class="rotation-icon" aria-hidden="true">↻</span>
      <p>Поверните телефон горизонтально</p>
    </div>
  </main>
</template>
