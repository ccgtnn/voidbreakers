<script setup lang="ts">
import { computed, onBeforeUnmount, provide, ref } from 'vue';
import BattleScreen from '../components/BattleScreen.vue';
import { scenes } from './scenes';
import { createSandboxSession } from './session';
import './sandbox.css';
import { projectileAppearanceKey } from '../game/projectileAppearance';
const emit = defineEmits<{ menu: [] }>();
const selected = ref(0);
provide(projectileAppearanceKey, computed(() => scenes[selected.value]?.projectileAppearance ?? 'default'));
const session = createSandboxSession(scenes[0]!);
const { phase, error } = session;
function select() { session.select(scenes[selected.value]!); }
function menu() { session.close(); emit('menu'); }
onBeforeUnmount(session.close);
</script>

<template>
  <BattleScreen sandbox>
    <section class="effects-sandbox" aria-label="Проверка эффектов">
      <label>Проверка эффектов
        <select v-model="selected" @change="select">
          <option v-for="(scene, index) in scenes" :key="scene.id" :value="index">{{ scene.title }}</option>
        </select>
      </label>
      <div class="sandbox-buttons">
        <button type="button" :disabled="phase !== 'ready'" @click="session.play">Воспроизвести</button>
        <button type="button" @click="session.repeat">Повторить</button>
        <button type="button" @click="session.reset">Сбросить</button>
        <button type="button" @click="menu">В меню</button>
      </div>
      <span v-if="error" role="alert">{{ error }}</span>
    </section>
  </BattleScreen>
</template>
