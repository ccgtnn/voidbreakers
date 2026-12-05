<script setup lang="ts">
import { computed, onBeforeUnmount, provide, ref } from 'vue';
import BattleScreen from '../components/BattleScreen.vue';
import { scenes } from './scenes';
import { createSandboxSession } from './session';
import './sandbox.css';
import HealingTuning from './HealingTuning.vue';
import { createHealingTuning } from './healingTuning';
import { healingPresetKey, DEFAULT_HEALING_PRESET } from '../discharge/healingPreset';
import ProjectileTuning from './ProjectileTuning.vue';
import { createProjectileTuning, projectileStorage } from './projectileTuning';
import { projectileAppearanceKey, priestProjectilePresetKey } from '../game/projectileAppearance';
const emit = defineEmits<{ menu: [] }>();
const selected = ref(0);
const showTuning = ref(true);
const priestPreview = computed(() => scenes[selected.value]?.projectileAppearance === 'priest-preview');
const healingPreview = computed(() => scenes[selected.value]?.id === 'priest-healing');
const hasTuning = computed(() => priestPreview.value || healingPreview.value);
provide(projectileAppearanceKey, computed(() => scenes[selected.value]?.projectileAppearance ?? 'default'));
const tuning = createProjectileTuning(projectileStorage());
const { draft } = tuning;
const healing = createHealingTuning(projectileStorage());
provide(healingPresetKey, computed(() => healingPreview.value ? healing.active.value : DEFAULT_HEALING_PRESET));
provide(priestProjectilePresetKey, computed(() => tuning.active.value));
const session = createSandboxSession(scenes[0]!, () => { tuning.snapshot(); healing.snapshot(); });
const { phase, error } = session;
function select() { session.select(scenes[selected.value]!); }
function menu() { session.close(); emit('menu'); }
onBeforeUnmount(session.close);
</script>

<template>
  <section class="effects-sandbox" :class="{ 'has-tuning': hasTuning && showTuning }" aria-label="Проверка эффектов">
    <header class="sandbox-toolbar">
      <label>Сцена
        <select v-model="selected" @change="select">
          <option v-for="(scene, index) in scenes" :key="scene.id" :value="index">{{ scene.title }}</option>
        </select>
      </label>
      <div class="sandbox-buttons">
        <button type="button" :disabled="phase !== 'ready'" @click="session.play">Воспроизвести</button>
        <button type="button" @click="session.repeat">Повторить</button>
        <button type="button" @click="session.reset">Сбросить</button>
        <button type="button" @click="menu">В меню</button>
        <button v-if="hasTuning" type="button" :aria-expanded="showTuning" aria-controls="sandbox-tuning"
          @click="showTuning = !showTuning">{{ showTuning ? 'Скрыть настройки' : 'Показать настройки' }}</button>
      </div>
      <span v-if="error" role="alert">{{ error }}</span>
    </header>
    <div class="sandbox-field"><BattleScreen sandbox /></div>
    <aside v-if="hasTuning" v-show="showTuning" id="sandbox-tuning" class="sandbox-tuning" aria-label="Настройка эффекта">
      <HealingTuning v-if="healingPreview" :preset="healing.draft.value" @update="healing.update" @reset="healing.reset" @repeat="session.repeat" />
      <ProjectileTuning v-else :preset="draft" @update="tuning.update" @reset="tuning.reset" @repeat="session.repeat" />
    </aside>
  </section>
</template>
