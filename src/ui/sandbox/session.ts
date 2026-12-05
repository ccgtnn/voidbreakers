import { readonly, ref, watch } from 'vue';
import { animationBusy, createSandboxPresentation, skipAnimations } from '../game/store';
import type { EffectScene, ScenePosition } from './scenes/setup';

export function createSandboxSession(initial: EffectScene, beforePlay?: () => void) {
  const presentation = createSandboxPresentation();
  const phase = ref<'ready' | 'running' | 'done'>('ready');
  const error = ref('');
  let scene = initial, position: ScenePosition, index = 0, closed = false;
  function reset() {
    if (closed) return;
    phase.value = 'ready'; index = 0; error.value = '';
    position = scene.create();
    presentation.load(position.state);
  }
  function next() {
    while (!closed && phase.value === 'running' && !animationBusy.value) {
      const action = position.actions[index++];
      if (!action) { phase.value = 'done'; return; }
      if (!presentation.act(action)) {
        phase.value = 'done'; error.value = 'Не удалось выполнить действие сцены'; return;
      }
    }
  }
  const stop = watch(animationBusy, busy => { if (!busy) next(); }, { flush: 'post' });
  function play() { if (!closed && phase.value === 'ready') { beforePlay?.(); phase.value = 'running'; next(); } }
  function repeat() { reset(); play(); }
  function select(nextScene: EffectScene) { scene = nextScene; reset(); }
  function skip() {
    if (closed || phase.value !== 'running') return;
    // Finish the sequence via the same dispatch and playback skip, without scheduling a new run.
    phase.value = 'done';
    skipAnimations();
    for (const action of position.actions.slice(index)) {
      if (!presentation.act(action)) { error.value = 'Не удалось выполнить действие сцены'; break; }
      skipAnimations();
    }
    index = position.actions.length;
  }
  function close() {
    if (closed) return;
    closed = true; stop(); phase.value = 'ready'; presentation.close();
  }
  reset();
  return { phase: readonly(phase), error: readonly(error), play, repeat, reset, select, skip, close };
}
