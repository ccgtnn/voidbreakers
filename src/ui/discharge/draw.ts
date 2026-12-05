import type { HealingPreset } from './healingPreset';
import { drawHealing, type HealingTarget } from './healing';
import { DISCHARGE as S, clamp, curve, point, tangent, random, reveal, type Curve, type Point } from './model';
export interface Frame { progress: number; origin: Point; targets: Point[]; healing?: HealingTarget[]; healingPreset?: Readonly<HealingPreset>; reduced: boolean }
/** Stateless light: smooth cubic sections, tapered tips and fixed seeded branches. */
export function drawDischarge(ctx: CanvasRenderingContext2D, frame: Frame) {
  const { progress: p, origin, targets, reduced } = frame;
  if (p >= 1) return;
  const healing = frame.healing ?? [];
  drawHealing(ctx, healing, p, reduced, frame.healingPreset);
  if (!targets.length) return;
  const reserved = healing.length ? S.healingParticles : 0;
  const particles = S.particles - reserved, contactParticles = S.contactParticles - reserved;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  const glow = (at: Point, radius: number, opacity: number) => {
    if (opacity <= 0 || radius <= 0) return;
    const gradient = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, radius);
    gradient.addColorStop(0, S.white); gradient.addColorStop(.12, S.mint);
    gradient.addColorStop(.4, `${S.halo}85`); gradient.addColorStop(1, `${S.halo}00`);
    ctx.globalAlpha = opacity; ctx.fillStyle = gradient;
    ctx.fillRect(at.x - radius, at.y - radius, radius * 2, radius * 2);
  };
  const strand = (c: Curve, head: number, strength: number, width: number, index: number) => {
    for (const [layer, style] of S.layers.entries()) {
      ctx.strokeStyle = layer < 2 ? S.halo : layer === 2 ? S.mint : S.white;
      for (let i = 0; i < S.segments; i++) {
        const a = i / S.segments * head, b = (i + 1) / S.segments * head;
        const start = point(c, a), end = point(c, b), va = tangent(c, a), vb = tangent(c, b), dt = (b - a) / 3;
        const taper = Math.sin(Math.PI * (i + .5) / S.segments) ** .5;
        const texture = .8 + .2 * Math.sin(a * 22 + index * 2 + p * 7);
        const dissolve = p <= S.contact ? 1 : clamp(1 - (p - S.contact) / (S.dissolve - S.contact));
        const fragments = p <= S.contact ? 1 : .5 + .5 * Math.sin(a * 34 + index * 3 + p * 14);
        ctx.lineWidth = Math.max(.1, style.width * width * taper * texture);
        ctx.globalAlpha = style.alpha * strength * dissolve * fragments;
        ctx.beginPath(); ctx.moveTo(start.x, start.y);
        ctx.bezierCurveTo(start.x + va.x * dt, start.y + va.y * dt, end.x - vb.x * dt, end.y - vb.y * dt, end.x, end.y);
        ctx.stroke();
      }
    }
  };
  const charge = clamp(p / S.launch), after = clamp((p - S.contact) / (1 - S.contact));
  if (!reduced) {
    glow(origin, 58 + Math.sin(p * 16) * 4, Math.sin(Math.PI * clamp(p / S.contact)) * .7);
    glow(origin, 7 + charge * 9, (1 - clamp((p - S.launch) / .2)) * charge);
    if (p > S.launch && p < S.dissolve) targets.forEach((target, index) => {
      const c = curve(origin, target, index, Math.min(p, S.contact));
      const head = reveal(p);
      strand(c, head, 1, 1, index);
      for (let branch = 0; branch < 2; branch++) {
        const root = .28 + branch * .25, end = Math.min(.96, root + .3);
        if (head <= root) continue;
        const tip = point(c, end), sign = branch ? -1 : 1;
        tip.x += sign * (16 + random(index + branch + 70) * 32); tip.y += sign * 12;
        const twig = curve(point(c, root), tip, index + branch + 100, Math.min(p, S.contact));
        strand(twig, clamp((head - root) / (1 - root)), .65, .4, index + branch);
      }
      if (p < S.contact) glow(point(c, head), 15, .45);
    });
  }
  if (p >= S.contact) for (const target of targets) {
    glow(target, reduced ? 23 : 48, (1 - clamp(after / .52)) ** 2 * (reduced ? .5 : .9));
    glow(target, 9, (1 - clamp(after / .28)) ** 2);
  }
  if (!reduced) for (let i = 0; i < particles; i++) {
    const angle = random(i + 300) * Math.PI * 2;
    if (i < S.chargeParticles && p < S.launch) {
      const radius = (1 - charge) ** 1.5 * (30 + random(i + 400) * 50);
      glow({ x: origin.x + Math.cos(angle + charge) * radius, y: origin.y + Math.sin(angle + charge) * radius * .6 }, 4, Math.sin(charge * Math.PI) * .8);
    } else if (i >= S.chargeParticles && i < S.chargeParticles + contactParticles && p >= S.contact) {
      const index = (i - S.chargeParticles) % targets.length, target = targets[index]!;
      const heading = Math.atan2(target.y - origin.y, target.x - origin.x) + (random(i + 500) - .5) * 2.5;
      const distance = (1 - (1 - after) ** 3) * (24 + random(i + 600) * 54);
      glow({ x: target.x + Math.cos(heading) * distance, y: target.y + Math.sin(heading) * distance }, 3.5, (1 - after) ** 2);
    } else if (i >= S.chargeParticles + contactParticles && p >= S.contact) {
      const c = curve(origin, targets[i % targets.length]!, i % targets.length, S.contact);
      const at = point(c, .15 + random(i + 700) * .7);
      glow({ x: at.x + Math.cos(angle) * after * 32, y: at.y + Math.sin(angle) * after * 32 }, 5, (1 - after) ** 3 * .7);
    }
  }
  ctx.restore();
}
