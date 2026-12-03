<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { shown as match, shownViewer as viewer, animationBusy, botFailure, heroes, actions, act } from '../game/store';
import { catalog } from '../game/catalog';
import { handCard } from '../game/selectors';
import { mulliganLabel, toggleReplacement } from '../game/mulligan';
import CardView from './CardView.vue';
defineProps<{ handoff: boolean }>();
defineEmits<{ ready: []; restart: []; menu: [] }>();
const replace = ref<number[]>([]);
watch(viewer, () => { replace.value = []; }, { flush: 'sync' });
const choice = computed(() => {
  const pending = match.value.pendingChoices[0];
  return pending?.player === viewer.value ? pending : undefined;
});
const hand = computed(() => match.value.players[viewer.value].hand.map(c => handCard(c, actions.value)));
const discover = computed(() => {
  const pending = choice.value;
  if (pending?.kind !== 'discover') return [];
  return actions.value.flatMap(action => action.type === 'choose'
    ? [{ action, card: catalog.get(pending.options[action.index]!)! }] : []);
});
function finishMulligan() {
  if (act({ type: 'mulligan', player: viewer.value, replace: replace.value })) replace.value = [];
}
</script>

<template>
  <template v-if="!animationBusy">
  <div v-if="botFailure" class="game-overlay" role="dialog" aria-modal="true" aria-label="Ошибка бота">
    <h1>Бот не смог сделать ход</h1>
    <button type="button" @click="$emit('restart')">Новая партия</button>
    <button type="button" @click="$emit('menu')">В меню</button>
  </div>
  <div v-else-if="match.winner !== null" class="game-overlay" role="dialog" aria-modal="true" aria-label="Конец матча">
    <h1>{{ match.winner === 'draw' ? 'Ничья' : `Победа: ${heroes[match.winner]!.name}` }}</h1>
    <button type="button" @click="$emit('restart')">Новая партия</button>
    <button type="button" @click="$emit('menu')">В меню</button>
  </div>
  <div v-else-if="handoff" class="game-overlay" role="dialog" aria-modal="true" aria-label="Передача устройства">
    <h1>Ход: {{ heroes[viewer]!.name }}</h1>
    <button type="button" autofocus @click="$emit('ready')">Я готов</button>
  </div>
  <div v-else-if="choice?.kind === 'mulligan'" class="game-overlay choice-overlay" role="dialog"
    :style="{ '--choice-count': Math.max(1, hand.length) }" aria-modal="true" aria-label="Муллиган">
    <h1>Выберите карты на замену</h1>
    <div class="mulligan-hand">
      <button v-for="entry in hand" :key="entry.instanceId" type="button" class="mulligan-card"
        :aria-label="entry.card.name" :aria-pressed="replace.includes(entry.instanceId)"
        @click="replace = toggleReplacement(replace, entry.instanceId)">
        <CardView :card="entry.card" :cost="entry.cost" />
        <span v-if="replace.includes(entry.instanceId)" class="replacement-mark" aria-hidden="true">✕</span>
      </button>
    </div>
    <button type="button" class="mulligan-confirm" @click="finishMulligan">{{ mulliganLabel(replace.length) }}</button>
  </div>
  <div v-else-if="choice?.kind === 'discover'" class="game-overlay choice-overlay discover-overlay" role="dialog"
    :style="{ '--choice-count': Math.max(1, discover.length) }" aria-modal="true" aria-label="Раскопка">
    <h1>Раскопка: выберите карту</h1>
    <div class="mulligan-hand">
      <button v-for="entry in discover" :key="entry.action.index" type="button" class="mulligan-card"
        :aria-label="entry.card.name" @click="act(entry.action)"><CardView :card="entry.card" /></button>
    </div>
  </div>
  </template>
</template>

<style src="../styles/game.css" />
