<script setup lang="ts">
import { groupSpeed } from '../game/animationSpeed';
import { computed, ref, watch } from 'vue';
import { match, shownViewer as viewer, animationBusy, animationSpeeds, animationStep, botFailure, heroes, act, reducedMotion } from '../game/store';
import { ANIMATION_MS, motionFactor } from '../game/animationQueue';
import { catalog } from '../game/catalog';
import { mulliganLabel, toggleReplacement } from '../game/mulligan';
import { useChoicePresentation } from '../game/useChoicePresentation';
import { hasPresentedChoice } from '../game/presentation';
import { useControls } from '../game/controls';
import EffectChoice from './EffectChoice.vue';
import MatchResult from './MatchResult.vue';
import CardView from './CardView.vue';
const props = defineProps<{ handoff: boolean }>();
defineEmits<{ ready: []; restart: []; menu: [] }>();
const replace = ref<number[]>([]);
watch(match, () => { replace.value = []; }, { flush: 'sync' });
const { scene: currentScene, interactive: currentInteractive, chooseAction, isCurrent } = useChoicePresentation(() => props.handoff);
const historical = computed(() => animationStep.value?.structure?.choice ? animationStep.value.structure : undefined);
const scene = computed(() => historical.value ?? (hasPresentedChoice(currentScene.value?.token) ? currentScene.value : undefined));
const token = computed(() => {
  const current = currentScene.value;
  if (!current) return;
  if (!historical.value) return current.token;
  return historical.value.token === current.token ? current.token : undefined;
});
const interactive = computed(() => currentInteractive.value && !!token.value);
const { selection, input, isBlocked } = useControls();
const targeting = computed(() => scene.value?.choice === 'chooseOne' && selection.value.kind === 'choice');
const count = computed(() => scene.value?.branches?.length ?? scene.value?.cards.length ?? 0);
const title = computed(() => scene.value?.choice === 'chooseOne' ? 'Выберите эффект'
  : scene.value?.choice === 'mulligan' ? (scene.value.faceUp ? 'Выберите карты на замену' : 'Соперник выбирает стартовую руку')
  : 'Раскопка: выберите карту');
const result = computed(() => animationStep.value?.kind === 'resultBanner' || animationStep.value?.kind === 'resultButtons'
  ? animationStep.value.structure?.winner : animationBusy.value ? null : match.value.winner);
type ChoiceToken = NonNullable<typeof currentScene.value>['token'] | undefined;
function finishMulligan(token: ChoiceToken) {
  if (token && isCurrent(token) && interactive.value && act({ type: 'mulligan', player: viewer.value, replace: replace.value })) replace.value = [];
}
function choose(index: number, token: ChoiceToken, instanceId?: number) {
  if (!token || !isCurrent(token) || !interactive.value || isBlocked.value) return;
  if (scene.value?.choice === 'chooseOne') { input({ kind: 'choice', index }); return; }
  if (scene.value?.choice === 'mulligan' && instanceId !== undefined) replace.value = toggleReplacement(replace.value, instanceId);
  else {
    const action = chooseAction(index, token);
    if (action) act(action);
  }
}
</script>

<template>
  <div v-if="!animationBusy && botFailure" class="game-overlay" role="dialog" aria-modal="true" aria-label="Ошибка бота">
    <h1>Бот не смог сделать ход</h1>
    <button type="button" @click="$emit('restart')">Новая партия</button>
    <button type="button" @click="$emit('menu')">В меню</button>
  </div>
  <MatchResult v-else-if="result !== null && result !== undefined" :winner="result"
    :buttons="!animationBusy || animationStep?.kind === 'resultButtons'" @restart="$emit('restart')" @menu="$emit('menu')" />
  <div v-else-if="handoff && !animationBusy" class="game-overlay" role="dialog" aria-modal="true" aria-label="Передача устройства">
    <h1>Ход: {{ heroes[viewer]!.name }}</h1>
    <button type="button" autofocus @click="$emit('ready')">Я готов</button>
  </div>
  <div v-else-if="targeting" class="choice-target-prompt" role="status">
    <span>Выберите цель</span>
    <button type="button" :disabled="!interactive || isBlocked" @click="input({ kind: 'cancel' })">Отмена</button>
  </div>
  <template v-else v-for="choiceToken in scene ? [token] : []">
  <div v-if="scene" class="game-overlay choice-overlay structure-choice" :data-historical-choice="historical ? '' : undefined" :class="{ 'discover-overlay': scene.choice !== 'mulligan' }"
    role="dialog" :style="{ '--choice-count': Math.max(1, count), '--structure-hover-ms': ANIMATION_MS.discoverEnter * motionFactor(reducedMotion(), groupSpeed(animationSpeeds, 'choices')) + 'ms' }" aria-modal="true"
    :aria-label="title">
    <h1>{{ title }}</h1>
    <div v-if="scene.branches" class="mulligan-hand">
      <button v-for="(branch, index) in scene.branches" :key="index" :data-choice-card="index"
        :style="{ '--choice-fan': index - (count - 1) / 2 }" type="button" class="mulligan-card"
        :disabled="!interactive || isBlocked || !chooseAction(index)" @click="choose(index, choiceToken)">
        <EffectChoice :branch="branch" />
      </button>
    </div>
    <div v-else class="mulligan-hand">
      <button v-for="(entry, index) in scene.cards" :key="index" :data-choice-card="index" :style="{ '--choice-fan': index - (scene.cards.length - 1) / 2 }" type="button" class="mulligan-card"
        :disabled="!interactive" :aria-label="scene.faceUp ? catalog.get(entry.cardId)?.name : 'Карта соперника'"
        :aria-pressed="scene.choice === 'mulligan' && entry.instanceId !== undefined && replace.includes(entry.instanceId)"
        @click="choose(index, choiceToken, entry.instanceId)">
        <CardView v-if="scene.faceUp && catalog.has(entry.cardId)" :card="catalog.get(entry.cardId)!" />
        <div v-else class="card-back"><span /></div>
        <span v-if="entry.instanceId !== undefined && replace.includes(entry.instanceId)" class="replacement-mark" aria-hidden="true">✕</span>
      </button>
    </div>
    <button v-if="scene.choice === 'mulligan' && scene.faceUp" type="button" class="mulligan-confirm" :disabled="!interactive"
      @click="finishMulligan(choiceToken)">{{ mulliganLabel(replace.length) }}</button>
  </div>
  </template>
</template>

<style src="../styles/game.css" />
<style src="../styles/structure.css" />
