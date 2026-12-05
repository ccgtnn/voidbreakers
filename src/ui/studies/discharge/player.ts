import { bufferSize, DISCHARGE } from '../../game/discharge/model';
import { drawDischarge, type Frame } from '../../game/discharge/draw';
/** The study owns one RAF. A generation guard also rejects already queued callbacks. */
export function createDischargePlayer(canvas: HTMLCanvasElement, read: () => Omit<Frame, 'progress'>) {
  let raf = 0, generation = 0;
  function stop() {
    generation++; cancelAnimationFrame(raf); raf = 0;
    canvas.width = canvas.height = 1;
  }
  function replay(width: number, height: number, speed: number, dpr: number) {
    stop();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = bufferSize(width, height, dpr);
    canvas.width = size.width; canvas.height = size.height;
    const version = generation, start = performance.now(), frame = read();
    const tick = (now: number) => {
      if (version !== generation) return;
      const progress = Math.min(1, (now - start) * speed / DISCHARGE.duration);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      drawDischarge(ctx, { ...frame, progress });
      if (progress < 1) raf = requestAnimationFrame(tick);
      else stop();
    };
    raf = requestAnimationFrame(tick);
  }
  return { replay, stop };
}
