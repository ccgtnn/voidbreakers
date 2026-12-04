<script setup lang="ts">
import '../styles/vars.css';
import '../styles/battle.css';
import '../styles/game.css';
import EffectsSandbox from './EffectsSandbox.vue';
import SettingsPanel from '../components/SettingsPanel.vue';
function menu() { window.location.assign(import.meta.env.BASE_URL); }
</script>

<template>
  <EffectsSandbox @menu="menu" />
  <SettingsPanel />
</template>
