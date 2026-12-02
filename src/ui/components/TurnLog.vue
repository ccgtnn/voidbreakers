<template>
  <div class="turn-log" aria-hidden="true">
    <span v-for="entry in 5" :key="entry" class="turn-medallion" />
  </div>
</template>

<style scoped>
.turn-log {
  position: absolute;
  left: var(--log-x);
  top: var(--log-y);
  width: var(--log-width);
  height: var(--log-height);
  display: flex;
  flex-direction: column;
  justify-content: space-evenly;
  align-items: center;
  border: var(--line-width) solid var(--steel-edge);
  border-radius: var(--panel-radius);
  background: var(--panel-fill);
}
.turn-medallion {
  width: var(--medallion-size);
  height: var(--medallion-size);
  border: var(--frame-width) solid var(--steel-edge);
  border-radius: var(--oval-radius);
  background: var(--medallion-fill);
  box-shadow: var(--frame-shadow);
}
</style>
