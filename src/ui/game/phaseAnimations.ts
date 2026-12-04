import { watch, type Ref } from 'vue';

/** One phase lease, registered before rendering. Completion/cancel callbacks are detached on disposal. */
export function finishVisualPhase(animations: Animation[], release: () => void, cleanup: () => void, paused: Readonly<Ref<boolean>>) {
  let remaining = animations.length, disposed = false;
  const pending = new Set<() => void>();
  const stopWatching = watch(paused, value => {
    if (!value) { const callbacks = [...pending]; pending.clear(); callbacks.forEach(run => run()); }
  }, { flush: 'sync' });
  const finish = () => { if (!disposed && !--remaining) release(); };
  for (const animation of animations) {
    const arrival = animation.onfinish;
    let ended = false;
    const done = () => { if (!ended) { ended = true; finish(); } };
    animation.onfinish = event => {
      const complete = () => { if (!disposed) { arrival?.call(animation, event); done(); } };
      if (paused.value) pending.add(complete); else complete();
    };
    animation.oncancel = done;
    if (animation.playState === 'finished' || animation.playState === 'idle') done();
  }
  if (!animations.length) release();
  return () => {
    disposed = true; stopWatching(); pending.clear();
    animations.forEach(a => { a.onfinish = a.oncancel = null; });
    cleanup();
    release();
  };
}
