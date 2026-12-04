<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { calculateSceneScale, isPortrait, selectBattleLayout, type BattleLayout } from '../layout';
import { createFullscreenTouch } from '../fullscreen';
import AnimationLayer from './AnimationLayer.vue';
import TurnBanner from './TurnBanner.vue';
import Hero from './Hero.vue';
import PointerLayer from './PointerLayer.vue';
import BoardRow from './BoardRow.vue';
import MatchOverlays from './MatchOverlays.vue';
import { shown as match, shownViewer as viewer, animationBusy, inputBusy, skipAnimations, actions, lastError, heroes, act, restartMatch, mode, botBusy, goToMenu } from '../game/store';
import { provideControls } from '../game/controls';
import { battleSides, canEndTurn } from '../game/view';
import HandRow from './HandRow.vue';
import ManaColumn from './ManaColumn.vue';
import Deck from './Deck.vue';
import EndTurnButton from './EndTurnButton.vue';
import TurnLog from './TurnLog.vue';
import RopeFuse from './RopeFuse.vue';
import { useBattleTimer } from '../game/useBattleTimer';
import { match as logical, animationCompletedSteps } from '../game/store';
import { structureHand, hideStructureHand } from '../game/structureHand';
import { handCard } from '../game/selectors';

const props = defineProps<{ sandbox?: boolean }>();
const handoff = ref(mode.value === 'hot-seat');
const { input, cancelSelection } = provideControls(computed(() => props.sandbox || handoff.value));
function restart() {
  handoff.value = mode.value === 'hot-seat';
  restartMatch();
}
watch(viewer, () => { handoff.value = mode.value === 'hot-seat' && match.value.winner === null; }, { flush: 'sync' });
const turnTimer = props.sandbox ? ref({ phase: 'hidden' as const, fraction: 0 })
  : useBattleTimer(cancelSelection, () => handoff.value);
const sides = computed(() => battleSides(match.value, actions.value, heroes, viewer.value).map(entry => {
  const hand = structureHand(match.value, logical.value, entry.id, animationCompletedSteps.value);
  return { ...entry, hand: entry.side === 'player' ? hand.map(c => handCard(c, actions.value)) : [], count: hand.length,
    hideHand: handoff.value || hideStructureHand(match.value, entry.id, animationCompletedSteps.value) };
}));
const canEnd = computed(() => canEndTurn(actions.value));
function endTurn() {
  const action = actions.value.find(a => a.type === 'endTurn');
  if (action && !handoff.value) act(action);
}


const layout = ref<BattleLayout>('desktop');
const showRotationOverlay = ref(false);
const touchFullscreen = createFullscreenTouch();
function firstBattleTouch(event: PointerEvent) {
  void touchFullscreen(event.pointerType, mode.value !== null && layout.value === 'phone'
    && !showRotationOverlay.value && !isPortrait(window.innerWidth, window.innerHeight));
}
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

function skipOnEmpty(event: MouseEvent) {
  const target = event.target;
  if (!props.sandbox && animationBusy.value && target instanceof Element && target.closest('.battle-table, .board-row')
    && !target.closest('button')) { skipAnimations(); event.stopPropagation(); }
}
function cancelKey(event: KeyboardEvent) { if (event.key === 'Escape') input({ kind: 'cancel' }); }
onMounted(() => {
  window.addEventListener('keydown', cancelKey);
  void resizeScene();
  window.addEventListener('resize', resizeScene);
  window.addEventListener('orientationchange', resizeScene);
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', cancelKey);
  window.removeEventListener('resize', resizeScene);
  window.removeEventListener('orientationchange', resizeScene);
});
</script>

<template>
  <main @pointerup.capture="firstBattleTouch" class="battle-viewport" aria-label="Поле боя">
    <div ref="scene" class="battle-scene" @click.capture="skipOnEmpty" :data-layout="layout">
      <div :inert="handoff || sandbox">
        <div class="battle-table" aria-hidden="true" @click="input({ kind: 'cancel' })"><span class="battle-rift" /></div>
        <button v-if="!sandbox" class="battle-menu" type="button" aria-label="В меню" @click="goToMenu">
          <span /><span /><span />
        </button>
        <TurnLog v-if="!sandbox" />
        <template v-for="entry in sides" :key="`${viewer}-${entry.side}`">
          <Hero :side="entry.side" :player="entry.player" :player-id="entry.id" :hero="entry.hero" />
          <HandRow :player-id="entry.id" v-if="!entry.hideHand" :side="entry.side" :cards="entry.hand" :count="entry.count" />
          <Deck :player-id="entry.id" :side="entry.side" :count="entry.player.deck.length" />
          <ManaColumn :side="entry.side" :crystals="entry.mana" />
          <BoardRow :side="entry.side" :player="entry.id" :minions="entry.board" />
        </template>
        <RopeFuse v-if="!sandbox" :phase="turnTimer.phase" :fraction="turnTimer.fraction" />
        <EndTurnButton v-if="!sandbox" :enabled="canEnd && !handoff && !inputBusy" :bot-busy="botBusy" :only-end="actions.length === 1 && canEnd" @end="endTurn" />
      </div>
      <slot />
      <AnimationLayer />
      <TurnBanner v-if="!sandbox" :handoff="handoff" />
      <PointerLayer v-if="!sandbox" />
      <MatchOverlays v-if="!sandbox" :handoff="handoff" @ready="handoff = false" @restart="restart" @menu="goToMenu" />
    </div>
    <div v-if="lastError" class="game-toast" role="alert">{{ lastError }}</div>
    <div v-if="showRotationOverlay" class="rotation-overlay" role="status">
      <span class="rotation-icon" aria-hidden="true">↻</span>
      <p>Поверните телефон горизонтально</p>
    </div>
  </main>
</template>
