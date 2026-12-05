<template>
  <span class="projectile-charge" />
  <span class="projectile-flight">
    <i class="projectile-core" />
    <i v-for="trail in 3" :key="trail" class="projectile-trail" :style="{ '--trail-index': trail }" />
  </span>
  <span class="projectile-contact">
    <i class="projectile-ring" />
    <i v-for="particle in 4" :key="particle" class="projectile-particle" />
  </span>
</template>
<style src="../styles/projectile.css" />
