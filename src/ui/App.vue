<script setup lang="ts">
import { shallowRef } from 'vue';
import './styles/vars.css';
import './styles/battle.css';
import { mode, newMatch, type MatchMode } from './game/store';
import type { MatchPicks } from './game/heroSelection';
import './styles/game.css';
import BattleScreen from './components/BattleScreen.vue';
import HeroSelect from './components/HeroSelect.vue';
import SettingsPanel from './components/SettingsPanel.vue';

function openEffects() { window.location.assign(`${import.meta.env.BASE_URL}effects.html`); }

const selectionMode = shallowRef<MatchMode | null>(null);
const lastPicks: Partial<Record<MatchMode, MatchPicks>> = {};

function start(picks: MatchPicks) {
  const selected = selectionMode.value;
  if (selected === null) return;
  newMatch(selected, picks);
  lastPicks[selected] = picks;
  selectionMode.value = null;
}
</script>

<template>
  <BattleScreen v-if="mode !== null" />
  <HeroSelect v-else-if="selectionMode !== null" :mode="selectionMode" :previous="lastPicks[selectionMode]"
    @start="start" @back="selectionMode = null" />
  <main v-else class="game-overlay main-menu" aria-label="Выбор режима">
    <h1>VoidBreakers</h1>
    <button type="button" @click="openEffects">Проверка эффектов</button>
    <button type="button" @click="selectionMode = 'bot'">Против бота</button>
    <button type="button" @click="selectionMode = 'hot-seat'">Сам с собой</button>
  </main>
  <SettingsPanel />
</template>
