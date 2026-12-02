import type { MatchEvent } from '../../engine/index';
import type { EntityRef } from '../../effects/index';

export const ANIMATION_MS = { attack: 350, impact: 500, death: 450, summon: 300,
  move: 150, banner: 800, botPause: 700 } as const;
export const motionFactor = (reduced: boolean) => reduced ? .2 : 1;
export type AnimationItem =
  | { kind: 'attack'; event: Extract<MatchEvent, { type: 'attackDeclared' | 'attackCompleted' }> }
  | { kind: 'impact'; event: Extract<MatchEvent, { type: 'heroDamaged' | 'minionDamaged' | 'healed' }> }
  | { kind: 'death'; event: Extract<MatchEvent, { type: 'minionDied' }> }
  | { kind: 'summon'; event: Extract<MatchEvent, { type: 'minionSummoned' }> };
export interface AnimationStep { kind: AnimationItem['kind'] | 'move'; items: AnimationItem[]; duration: number }
function item(event: MatchEvent): AnimationItem | undefined {
  switch (event.type) {
    case 'attackDeclared': return { kind: 'attack', event };
    case 'heroDamaged': case 'minionDamaged': case 'healed':
      return event.amount > 0 ? { kind: 'impact', event } : undefined;
    case 'minionDied': return { kind: 'death', event };
    case 'minionSummoned': return { kind: 'summon', event };
    default: return undefined;
  }
}
/** Bookkeeping is zero-duration. Adjacent visual phases run their events in parallel. */
export function buildAnimationQueue(events: readonly MatchEvent[], reduced = false): AnimationStep[] {
  const steps: AnimationStep[] = [];
  for (const event of events) {
    const visual = item(event);
    if (!visual) continue;
    const previous = steps.at(-1);
    if (previous?.kind === visual.kind) previous.items.push(visual);
    else steps.push({ kind: visual.kind, items: [visual], duration: ANIMATION_MS[visual.kind] * motionFactor(reduced) });
  }
  // A following phase already gives neighbours time to move. A final death needs its own layout window.
  if (steps.at(-1)?.kind === 'death') steps.push({ kind: 'move', items: [], duration: ANIMATION_MS.move * motionFactor(reduced) });
  return steps;
}
export function animationTarget(item: AnimationItem): EntityRef {
  switch (item.kind) {
    case 'attack': return item.event.attacker;
    case 'impact': return item.event.type === 'heroDamaged' ? { kind: 'hero', player: item.event.player } : item.event.target;
    case 'death': return { kind: 'minion', player: item.event.player, instanceId: item.event.instanceId };
    case 'summon': return item.event.target;
  }
}
export const characterKey = (ref: EntityRef) => `${ref.kind}-${ref.player}-${ref.instanceId ?? ''}`;
