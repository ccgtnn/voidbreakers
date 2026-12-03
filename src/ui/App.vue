<script setup lang="ts">
import './styles/vars.css';
import './styles/battle.css';
import { mode, newMatch } from './game/store';
import './styles/game.css';
import BattleScreen from './components/BattleScreen.vue';
import SettingsPanel from './components/SettingsPanel.vue';
</script>

<template>
  <main v-if="mode === null" class="game-overlay" aria-label="Выбор режима">
    <h1>VoidBreakers</h1>
    <button type="button" @click="newMatch('bot')">Против бота</button>
    <button type="button" @click="newMatch('hot-seat')">Сам с собой</button>
  </main>
  <BattleScreen v-else />
  <SettingsPanel />
</template>
