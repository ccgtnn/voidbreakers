import { normalizeProjectilePreset, type ProjectilePreset } from './priestProjectilePreset';
import { flightProgress, priestPath, trailParticle, visualRandom, PRIEST_PARTICLES, PRIEST_CORE, PRIEST_RIBBON, PRIEST_TRAIL, type Point } from './priestCanvasModel';
export interface PriestFrame { from: Point; to: Point; progress: number; contact: boolean; reduced: boolean; seed: number; preset?: Readonly<ProjectilePreset> }
/** Stateless rendering: no accumulation, frame delta, game RNG or gameplay consequences. */
export function drawPriestCanvas(ctx: CanvasRenderingContext2D, texture: CanvasImageSource | undefined, frame: PriestFrame) {
  const { from, to, progress: p, contact, reduced, seed } = frame;
  const preset = normalizeProjectilePreset(frame.preset);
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
      for (let i = 0; i < preset.trailCount; i++) {
        const part = trailParticle(from, to, 1 + life * preset.lifetime, seed, i, preset);
        dot(part, PRIEST_TRAIL.residualRadius * preset.particleSize / PRIEST_TRAIL.radius, part.alpha * fade);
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
      for (let i = 0; i < preset.trailCount; i++) {
        const part = trailParticle(from, to, p, seed, i, preset); dot(part, preset.particleSize, part.alpha);
      }
      // Separated thinner fibers retain translucent texture; one fiber is exactly #149.
      const thickness = PRIEST_RIBBON.thickness * preset.ribbonThickness;
      const fiberWidth = thickness / Math.sqrt(preset.ribbons);
      for (let fiber = 0; fiber < preset.ribbons; fiber++) for (let i = PRIEST_RIBBON.strips; i > 0; i--) {
        const spacing = PRIEST_RIBBON.spacing * preset.ribbonLength;
        const t = Math.max(0, head - i * spacing), next = Math.max(0, head - (i - 1) * spacing);
        const a = priestPath(from, to, t, preset.bend), b = priestPath(from, to, next, preset.bend);
        const offset = preset.ribbons === 1 ? 0 : (fiber - (preset.ribbons - 1) / 2) * thickness * .8
          + Math.sin(next * 18 + fiber * 2) * thickness * .12;
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
        ctx.globalAlpha = (1 - i / (PRIEST_RIBBON.strips + 1)) * .45 / Math.sqrt(preset.ribbons);
        if (texture && next > t) ctx.drawImage(texture, -Math.hypot(b.x - a.x, b.y - a.y) - 2,
          offset - fiberWidth / 2, Math.hypot(b.x - a.x, b.y - a.y) + 2, fiberWidth);
        ctx.restore();
      }
      const point = priestPath(from, to, head, preset.bend);
      dot(point, PRIEST_CORE.glowRadius * preset.glowScale, .28); dot(point, PRIEST_CORE.radius * preset.coreScale, 1, true);
    }
  }
  ctx.restore();
}
