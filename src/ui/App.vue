<script setup lang="ts">
import { defineAsyncComponent, shallowRef } from 'vue';
import './styles/vars.css';
import './styles/battle.css';
import { mode, newMatch, type MatchMode } from './game/store';
import type { MatchPicks } from './game/heroSelection';
import './styles/game.css';
import BattleScreen from './components/BattleScreen.vue';
import HeroSelect from './components/HeroSelect.vue';
import SettingsPanel from './components/SettingsPanel.vue';

const dev = import.meta.env.DEV;
const devLabel = import.meta.env.DEV ? 'Проверка эффектов' : '';
const sandbox = shallowRef(false);
const EffectsSandbox = import.meta.env.DEV
  ? defineAsyncComponent(() => import('./dev/EffectsSandbox.vue')) : undefined;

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
  <component :is="EffectsSandbox" v-if="dev && sandbox" @menu="sandbox = false" />
  <BattleScreen v-else-if="mode !== null" />
  <HeroSelect v-else-if="selectionMode !== null" :mode="selectionMode" :previous="lastPicks[selectionMode]"
    @start="start" @back="selectionMode = null" />
  <main v-else class="game-overlay main-menu" aria-label="Выбор режима">
    <h1>VoidBreakers</h1>
    <button v-if="dev" type="button" @click="sandbox = true">{{ devLabel }}</button>
    <button type="button" @click="selectionMode = 'bot'">Против бота</button>
    <button type="button" @click="selectionMode = 'hot-seat'">Сам с собой</button>
  </main>
  <SettingsPanel />
</template>
