import { normalizeHealingPreset, type HealingCanvas } from '../discharge/healingPreset';
import { normalizeProjectilePreset, type PriestPreviewCanvas } from './priestProjectilePreset';
import { waveTargets, dischargeProgress } from './priestWaveModel';
import { drawDischarge } from '../discharge/draw';
import type { AnimationStep } from './animationQueue';
import { canvasSize, type Point } from './priestCanvasModel';
import { drawPriestCanvas } from './drawPriestCanvas';
let texture: HTMLImageElement | undefined;
let decoded: Promise<void> | undefined;
export function priestCanvas(scene: HTMLElement) {
  const node = scene.querySelector?.<HTMLCanvasElement>('canvas.priest-canvas');
  return node?.tagName === 'CANVAS' ? node : undefined;
}
/** Decode is awaited under the existing phase lease, before playback starts its clock. */
export function preparePriestCanvas(scene: HTMLElement): Promise<void> | undefined {
  const canvas = priestCanvas(scene);
  if (!canvas || canvas.dataset.phase === 'wave') return;
  return decoded ??= (async () => {
    try {
      const image = new Image();
      image.src = `${import.meta.env.BASE_URL}art/vfx/trail-ribbon.webp`;
      await image.decode(); texture = image;
    } catch { texture = undefined; } // Procedural light remains usable; never reject the queue.
  })();
}
/** WAAPI supplies the phase clock and lifecycle; RAF only samples it to paint. */
export function animatePriestCanvas(scene: HTMLElement, step: AnimationStep, reduced: boolean, animations: Animation[]) {
  const canvas = priestCanvas(scene);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const preset = normalizeProjectilePreset((canvas as PriestPreviewCanvas).projectilePreset);
  const healingPreset = normalizeHealingPreset((canvas as HealingCanvas).healingPreset);
  const rect = scene.getBoundingClientRect(), scale = rect.width / scene.clientWidth;
  const point = (selector: string): (Point & { width: number; height: number }) | undefined => {
    const node = scene.querySelector<HTMLElement>(selector);
    if (!node) return;
    const r = node.getBoundingClientRect();
    return { x: (r.left + r.width / 2 - rect.left) / scale, y: (r.top + r.height / 2 - rect.top) / scale, width: r.width / scale, height: r.height / scale };
  };
  const from = point(`[data-character="hero-${canvas.dataset.player}-"]`);
  const targets = canvas.dataset.phase === 'wave' ? waveTargets(step).flatMap(target => {
    const position = point(`[data-character="${target.key}"]`);
    return position ? [{ ...position, healing: target.healing }] : [];
  }) : [];
  const to = targets[0] ?? point(`[data-character="${canvas.dataset.target}"]`);
  if (!from || !to) return;
  const width = scene.clientWidth, height = scene.clientHeight;
  const styles = canvas.dataset.phase === 'wave' ? getComputedStyle(scene) : undefined;
  const px = (name: string) => parseFloat(styles?.getPropertyValue(name) ?? '0');
  const origin = { x: px('--hero-x'), y: px('--table-y') + px('--seam-y') };
  const size = canvasSize(width, height, globalThis.devicePixelRatio || 1);
  canvas.width = size.width; canvas.height = size.height;
  const clock = canvas.animate([{ opacity: 1 }, { opacity: 1 }], { duration: step.duration, fill: 'both' });
  animations.push(clock);
  let raf = 0, disposed = false;
  const render = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    const progress = Math.min(1, Number(clock.currentTime ?? 0) / step.duration);
    if (canvas.dataset.phase === 'wave') drawDischarge(ctx, {
      targets: targets.filter(t => !t.healing), healing: targets.filter(t => t.healing),
      progress: dischargeProgress(progress), reduced, origin, healingPreset });
    else drawPriestCanvas(ctx, texture, { from, to, progress, preset,
      contact: canvas.dataset.phase === 'contact', reduced, seed: Number(canvas.dataset.seed) || 1 });
  };
  const tick = () => {
    if (disposed) return;
    render();
    if (clock.playState !== 'finished' && clock.playState !== 'idle') raf = requestAnimationFrame(tick);
  };
  const finish = () => { if (!disposed) { cancelAnimationFrame(raf); render(); } };
  const cancel = () => {
    if (disposed) return;
    disposed = true; cancelAnimationFrame(raf);
    clock.removeEventListener('finish', finish); clock.removeEventListener('cancel', cancel);
    canvas.width = canvas.height = 1;
  };
  clock.addEventListener('finish', finish); clock.addEventListener('cancel', cancel);
  tick();
  return cancel;
}
