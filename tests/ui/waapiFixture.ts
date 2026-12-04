import { vi } from 'vitest';

/** Small fake-clock WAAPI adapter: includes delay in currentTime, as the browser does. */
export function timedAnimation(duration: number, delay = 0) {
  let time = 0, started = Date.now(), running = true;
  let playState: AnimationPlayState = 'running';
  let timer: ReturnType<typeof setTimeout> | undefined;
  const animation = {
    onfinish: null as (() => void) | null, oncancel: null as (() => void) | null,
    get currentTime() { return time + (running ? Date.now() - started : 0); },
    get playState() { return playState; },
    pause: vi.fn(() => { time = animation.currentTime; running = false; playState = 'paused'; clearTimeout(timer); }),
    play: vi.fn(() => { if (!running) { running = true; playState = 'running'; started = Date.now(); schedule(); } }),
    cancel: vi.fn(() => { clearTimeout(timer); running = false; playState = 'idle'; animation.oncancel?.(); }),
  };
  function schedule() {
    timer = setTimeout(() => {
      time = duration + delay; running = false; playState = 'finished'; animation.onfinish?.();
    }, Math.max(0, duration + delay - time));
  }
  schedule();
  return animation;
}
