import { visualRandom, type Point } from './priestCanvasModel';
import { PRIEST_WAVE as style } from './priestWaveModel';
import { WAVE_PHASES } from './wavePhases';
export interface PriestWaveFrame {
  targets: (Point & { player: number })[]; progress: number; reduced: boolean; seed: number; middle: number;
}
/** Pure drawing: one common contact, no collision detection or accumulated frame state. */
export function drawPriestWave(ctx: CanvasRenderingContext2D, frame: PriestWaveFrame) {
  const { targets, progress: p, reduced, seed, middle } = frame;
  if (!targets.length) return;
  const contact = WAVE_PHASES.contact;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  if (!reduced) {
    const travel = Math.max(0, Math.min(1, (p - WAVE_PHASES.prepared) / (contact - WAVE_PHASES.prepared)));
    const fade = p < contact ? Math.min(1, p / WAVE_PHASES.prepared) : Math.max(0, 1 - (p - contact) / .1);
    for (const player of new Set(targets.map(t => t.player))) {
      const group = targets.filter(t => t.player === player);
      const left = Math.min(...group.map(t => t.x)) - 65, right = Math.max(...group.map(t => t.x)) + 65;
      const end = group.reduce((sum, t) => sum + t.y, 0) / group.length;
      for (let i = style.trailCopies; i >= 0; i--) {
        const t = Math.max(0, travel - i * .045), y = middle + (end - middle) * t;
        ctx.globalAlpha = fade * (i ? .09 * (1 - i / (style.trailCopies + 1)) : .8);
        ctx.strokeStyle = style.color; ctx.lineWidth = i ? style.trailWidth : style.arcWidth;
        ctx.beginPath(); ctx.moveTo(left, y);
        ctx.quadraticCurveTo((left + right) / 2, y + (end < middle ? -40 : 40), right, y); ctx.stroke();
      }
    }
  }
  if (p >= contact) {
    const life = Math.min(1, (p - contact) / ((1 - contact) * style.fade)), fade = (1 - life) ** 2;
    for (const target of targets) {
      ctx.globalAlpha = fade * (reduced ? .3 : .7); ctx.fillStyle = style.color;
      ctx.beginPath(); ctx.arc(target.x, target.y, style.flashRadius, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = fade * .9; ctx.strokeStyle = style.white; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(target.x, target.y, reduced ? 12 : 8 + life * style.ringRadius, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = style.white; ctx.beginPath(); ctx.arc(target.x, target.y, 4, 0, Math.PI * 2); ctx.fill();
    }
    if (!reduced) for (let i = 0; i < style.particles; i++) {
      const target = targets[i % targets.length]!;
      const angle = visualRandom(seed, i) * Math.PI * 2;
      const distance = life * style.spread * (.4 + visualRandom(seed, i + style.particles));
      ctx.globalAlpha = fade * .8; ctx.fillStyle = style.color;
      ctx.beginPath(); ctx.arc(target.x + Math.cos(angle) * distance, target.y + Math.sin(angle) * distance, 1.7, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}
