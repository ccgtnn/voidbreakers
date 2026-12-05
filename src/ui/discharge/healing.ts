import { DISCHARGE as S, clamp, random, type Point } from './model';
export interface HealingTarget extends Point { width?: number; height?: number }
/** Gentle upward motes and a moving portrait contour; no impact flash or attack strand. */
export function drawHealing(ctx: CanvasRenderingContext2D, targets: HealingTarget[], p: number, reduced: boolean) {
  if (!targets.length || p < S.contact || p >= 1) return;
  const life = clamp((p - S.contact) / (1 - S.contact));
  const fade = Math.sin(Math.PI * Math.min(1, life * 1.5 + .18)) * (1 - life);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = S.mint; ctx.lineWidth = 2;
  for (const target of targets) {
    ctx.globalAlpha = fade * .45;
    const w = (target.width ?? 120) / 2, h = (target.height ?? 160) / 2, cut = 18;
    const corners = [[-w + cut, -h], [w - cut, -h], [w, -h + cut], [w, h - cut],
      [w - cut, h], [-w + cut, h], [-w, h - cut], [-w, -h + cut]];
    const perimeter = 4 * (w + h - 2 * cut) + 4 * Math.SQRT2 * cut;
    ctx.setLineDash(reduced ? [] : [perimeter * .3, perimeter * .7]);
    ctx.lineDashOffset = reduced ? 0 : -life * perimeter;
    ctx.beginPath();
    corners.forEach(([x, y], i) => {
      if (i === 0) ctx.moveTo(target.x + x!, target.y + y!);
      else ctx.lineTo(target.x + x!, target.y + y!);
    });
    ctx.closePath();
    ctx.stroke();
  }
  if (!reduced) for (let i = 0; i < S.healingParticles; i++) {
    const target = targets[i % targets.length]!;
    const rise = (life + random(i + 900) * .65) % 1;
    const x = target.x + (random(i + 950) - .5) * 72;
    const y = target.y + 44 - rise * 100;
    const radius = 3 + random(i + 1000) * 2;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, S.white); gradient.addColorStop(.3, S.mint);
    gradient.addColorStop(1, `${S.halo}00`);
    ctx.globalAlpha = fade * Math.sin(rise * Math.PI) * .7; ctx.fillStyle = gradient;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  ctx.restore();
}
