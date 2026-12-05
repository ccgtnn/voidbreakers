import { botRevealPhases } from './botCardReveal';
import { mechanicItem, type MechanicItem } from './animationMechanics';
import { battlecryAim, cardShow, playedSummon, castTarget, type AnimationContext, type CastItem, type PlayedSummon } from './castSteps';
import { splitArmor } from './armorSteps';
import { catalog } from './catalog';
import type { MatchEvent } from '../../engine/index';
import type { EntityRef } from '../../effects/index';

import { ANIMATION_MS, motionFactor } from './animationTiming';
export { ANIMATION_MS, motionFactor } from './animationTiming';
import { structurePlan, type StructureKind, type StructureScene } from './structureSteps';
export type AnimationItem =
  | { kind: 'secretSet'; event: Extract<MatchEvent, { type: 'secretSet' }> }
  | { kind: 'attack'; event: Extract<MatchEvent, { type: 'attackDeclared' | 'attackCompleted' }> }
  | { kind: 'impact'; event: Extract<MatchEvent, { type: 'heroDamaged' | 'minionDamaged' | 'healed' }> }
  | { kind: 'death'; event: Extract<MatchEvent, { type: 'minionDied' }> }
  | ({ kind: 'summon'; event: Extract<MatchEvent, { type: 'minionSummoned' }> } & PlayedSummon)
  | MechanicItem | CastItem;
export interface AnimationStep { kind: AnimationItem['kind'] | 'move' | StructureKind; items: AnimationItem[]; duration: number; speed?: number; reduced?: boolean; botReveal?: { reduced: boolean }; structure?: StructureScene }
function item(event: MatchEvent): AnimationItem | undefined {
  switch (event.type) {
    case 'secretSet': return { kind: 'secretSet', event };
    case 'attackDeclared': return { kind: 'attack', event };
    case 'heroDamaged': case 'minionDamaged': case 'healed':
      return event.amount > 0 ? { kind: 'impact', event } : undefined;
    case 'minionDied': return { kind: 'death', event };
    case 'minionSummoned': return { kind: 'summon', event };
    default: return undefined;
  }
}
/** Bookkeeping is zero-duration. Adjacent visual phases run their events in parallel. */
export function buildAnimationQueue(events: readonly MatchEvent[], reduced = false, context: AnimationContext = {}): AnimationStep[] {
  const steps: AnimationStep[] = [];
  const structure = structurePlan(events, context, reduced);
  const factor = motionFactor(reduced);
  let wave = false, newCast = false;
  function append(visual: AnimationItem) {
    // Each play starts a phase even when a human has no reveal between spells.
    const previous = newCast ? undefined : steps.at(-1);
    newCast = false;
    const duration = visual.kind === 'castShow' && visual.botReveal ? botRevealPhases(reduced).duration : (visual.kind === 'summon' && visual.played
      ? ANIMATION_MS[visual.entrance === 'legendary' ? 'legendaryLanding' : 'landing'] : ANIMATION_MS[visual.kind]) * factor;
    if (visual.kind === 'wave') wave = true;
    if (wave && previous?.kind === 'wave' && (visual.kind === 'impact' || visual.kind === 'armorHit' || 'status' in visual.event)) {
      previous.items.push(visual); return;
    }
    const flight = visual.kind === 'draw' || visual.kind === 'burn';
    const landing = visual.kind === 'summon' && (visual.played || previous?.items.some(i => i.kind === 'summon' && i.played));
    const repeatedArmor = visual.kind === 'armorHit' && previous?.items.some(i => i.kind === 'armorHit' && i.event.player === visual.event.player);
    if (previous && !landing && !repeatedArmor && visual.kind !== 'castShow' && visual.kind !== 'transform'
      && (previous.kind === visual.kind || (flight && ['draw', 'burn'].includes(previous.kind)))) {
      if (visual.kind === 'draw' || visual.kind === 'burn') visual.delay = previous.items.length * ANIMATION_MS.drawStagger * factor;
      previous.duration = Math.max(previous.duration, duration + ('delay' in visual ? visual.delay : 0));
      previous.items.push(visual);
    } else steps.push({ kind: visual.kind, items: [visual], duration,
      ...(visual.kind === 'castShow' && visual.botReveal ? { botReveal: { reduced } } : {}) });
  }
  for (const [index, part] of splitArmor(events, context).entries()) {
    if (part.armor) append(part.armor);
    const event = part.event;
    if (!event) continue;
    if (event.type === 'cardPlayed') newCast = true;
    steps.push(...(structure.steps.get(event) ?? []));
    if (structure.consumed.has(event)) continue;
    if (event.type === 'spellResolved' || event.type === 'minionDied' || event.type === 'minionSummoned') wave = false;
    const show = cardShow(event, context);
    if (show) append(show);
    const visual = item(event) ?? mechanicItem(event, events.slice(index + 1), catalog);
    if (!visual) continue;
    if (visual.kind === 'summon') Object.assign(visual, playedSummon(visual.event, events, context));
    if (visual.kind === 'summon' && visual.preplaced) {
      steps.push({ kind: 'summon', items: [visual], duration: 0 });
    } else append(visual);
    if (visual.kind === 'summon' && !visual.preplaced) {
      const aim = battlecryAim(visual.event, events);
      if (aim) append(aim);
    }
  }
  if (steps.at(-1)?.kind === 'death') steps.push({ kind: 'move', items: [], duration: ANIMATION_MS.move * factor });
  steps.push(...structure.tail);
  return steps.map(step => ({ ...step, reduced }));
}
export function animationTarget(item: AnimationItem): EntityRef {
  switch (item.kind) {
    case 'attack': return item.event.attacker;
    case 'impact': return item.event.type === 'heroDamaged' ? { kind: 'hero', player: item.event.player } : item.event.target;
    case 'death': return { kind: 'minion', player: item.event.player, instanceId: item.event.instanceId };
    case 'summon': case 'transform': return item.event.target;
    case 'battlecryAim': return item.source;
    case 'armorHit': case 'castShow': return castTarget(item);
    default:
      if ('status' in item.event) return item.event.target;
      if (item.kind === 'projectile') return item.event.target!;
      return { kind: 'hero', player: item.event.player };
  }
}
export const characterKey = (ref: EntityRef) => `${ref.kind}-${ref.player}-${ref.instanceId ?? ''}`;
