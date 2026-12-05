<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { PlayerId } from '../../engine/index';
import { animationCompleted, animationEvents, animationItems, shown, shownViewer } from '../game/store';
import { secretTokens } from '../game/secretPresentation';
import CardView from './CardView.vue';

const props = defineProps<{ player: PlayerId; concealed?: boolean }>();
const tokens = computed(() => secretTokens(shown.value, props.player, shownViewer.value,
  animationCompleted.value, animationItems.value, animationEvents.value, props.concealed));
const selected = ref<number>();
const preview = computed(() => tokens.value.find(c => c.instanceId === selected.value)?.card);
watch([() => props.concealed, shownViewer, tokens], () => { selected.value = undefined; }, { flush: 'sync' });
function hover(event: PointerEvent, instanceId: number) {
  if (event.pointerType === 'mouse') selected.value = instanceId;
}
function leave(event: PointerEvent) {
  if (event.pointerType === 'mouse') selected.value = undefined;
}
</script>

<template>
  <div v-if="tokens.length" class="secret-tokens" :data-secrets="player" aria-label="Секреты"
    @pointerleave="leave" @keydown.esc.stop="selected = undefined" @dragstart.prevent>
    <template v-for="token in tokens" :key="token.instanceId">
      <button v-if="token.card" class="secret-token" type="button" :aria-label="`Ваш секрет: ${token.card.name}`"
        :aria-expanded="selected === token.instanceId" @pointerenter="hover($event, token.instanceId)"
        @focus="selected = token.instanceId" @blur="selected = undefined"
        @click.stop="selected = token.instanceId">✧</button>
      <span v-else class="secret-token" role="img" aria-label="Неизвестный секрет">?</span>
    </template>
    <div v-if="preview" class="secret-preview" role="region" :aria-label="`Ваш секрет: ${preview.name}`">
      <CardView :card="preview" />
    </div>
  </div>
</template>

<style src="../styles/secrets.css" />
