<script setup lang="ts">
import { describeEffects, type ChooseOption } from '../../effects/index';
import { catalog } from '../game/catalog';
defineProps<{ branch: ChooseOption }>();
</script>

<template>
  <span class="effect-choice">
    <strong>{{ branch.label }}</strong>
    <span>{{ describeEffects(branch.effects, { lookup: id => catalog.get(id) }) }}</span>
  </span>
</template>

<style src="../styles/effect-choice.css" />
