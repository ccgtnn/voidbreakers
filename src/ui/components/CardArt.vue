<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { artUrl } from '../cards/presentation';
const props = withDefaults(defineProps<{ cardId: string; symbol?: string }>(), { symbol: '✦' });
const failed = ref(false);
const url = computed(() => artUrl(props.cardId));
watch(() => props.cardId, () => { failed.value = false; });
</script>

<template>
  <div class="card-art">
    <img v-if="url && !failed" v-bind="{ src: url }" alt="" draggable="false" @error="failed = true">
    <span v-else class="art-fallback" aria-hidden="true">{{ symbol }}</span>
  </div>
</template>

<style src="../styles/card-art.css" />
