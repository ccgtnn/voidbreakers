import { flightProgress, priestPath, trailParticle, visualRandom, PRIEST_PARTICLES, PRIEST_CORE, PRIEST_RIBBON, PRIEST_TRAIL, type Point } from './priestCanvasModel';
export interface PriestFrame { from: Point; to: Point; progress: number; contact: boolean; reduced: boolean; seed: number }
/** Stateless rendering: no accumulation, frame delta, game RNG or gameplay consequences. */
export function drawPriestCanvas(ctx: CanvasRenderingContext2D, texture: CanvasImageSource | undefined, frame: PriestFrame) {
  const { from, to, progress: p, contact, reduced, seed } = frame;
  const dot = (point: Point, radius: number, alpha: number, core = false) => {
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.fillStyle = core ? '#ffffff' : '#a2fff1';
    ctx.beginPath(); ctx.arc(point.x, point.y, radius, 0, Math.PI * 2); ctx.fill();
  };
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  if (contact) {
    // The contact phase starts only when playback installs visual consequences.
    const life = Math.min(1, p / (reduced ? .65 : .55));
    const fade = (1 - life) ** 2;
    dot(to, reduced ? 12 : 16 - life * 8, fade * (reduced ? .35 : .75));
    dot(to, 5, fade * .9, true);
    if (!reduced) {
      ctx.globalAlpha = fade * .7; ctx.strokeStyle = '#bbfff7'; ctx.lineWidth = 2 * (1 - life);
      ctx.beginPath(); ctx.arc(to.x, to.y, 8 + life * 28, 0, Math.PI * 2); ctx.stroke();
      const heading = Math.atan2(to.y - from.y, to.x - from.x);
      for (let i = 0; i < PRIEST_PARTICLES.shards; i++) {
        const angle = heading + (visualRandom(seed, i + 80) - .5) * 2.8;
        const distance = life * (18 + visualRandom(seed, i + 100) * 27);
        const x = to.x + Math.cos(angle) * distance, y = to.y + Math.sin(angle) * distance;
        ctx.globalAlpha = fade * .8; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(angle) * 6, y + Math.sin(angle) * 6); ctx.stroke();
      }
      // Small residual path fades alongside impact, without delaying the next phase.
      for (let i = 0; i < PRIEST_PARTICLES.trail; i++) {
        const part = trailParticle(from, to, 1 + life * PRIEST_TRAIL.lifetime, seed, i);
        dot(part, PRIEST_TRAIL.residualRadius, part.alpha * fade);
      }
    }
  } else if (!reduced) {
    if (p < .26) {
      const strength = p < .18 ? p / .18 : (1 - (p - .18) / .08);
      dot(from, (4 + strength * 8) * 1.2, strength * .35); dot(from, (2 + strength * 3) * 1.2, strength, true);
      for (let i = 0; i < PRIEST_PARTICLES.charge; i++) {
        const angle = i / PRIEST_PARTICLES.charge * Math.PI * 2 + p * 19;
        const radius = 22 * (1 - Math.min(1, p / .26)) + 5;
        dot({ x: from.x + Math.cos(angle) * radius, y: from.y + Math.sin(angle) * radius }, 1.5, strength * .8);
      }
    }
    if (p >= .18) {
      const head = flightProgress(p);
      for (let i = 0; i < PRIEST_PARTICLES.trail; i++) {
        const part = trailParticle(from, to, p, seed, i); dot(part, PRIEST_TRAIL.radius, part.alpha);
      }
      // Short textured strips follow successive tangents of the traversed Bezier.
      for (let i = PRIEST_RIBBON.strips; i > 0; i--) {
        const t = Math.max(0, head - i * PRIEST_RIBBON.spacing), next = Math.max(0, head - (i - 1) * PRIEST_RIBBON.spacing);
        const a = priestPath(from, to, t), b = priestPath(from, to, next);
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
        ctx.globalAlpha = (1 - i / (PRIEST_RIBBON.strips + 1)) * .45;
        if (texture && next > t) ctx.drawImage(texture, -Math.hypot(b.x - a.x, b.y - a.y) - 2, -PRIEST_RIBBON.thickness / 2, Math.hypot(b.x - a.x, b.y - a.y) + 2, PRIEST_RIBBON.thickness);
        ctx.restore();
      }
      const point = priestPath(from, to, head);
      dot(point, PRIEST_CORE.glowRadius, .28); dot(point, PRIEST_CORE.radius, 1, true);
    }
  }
  ctx.restore();
}
