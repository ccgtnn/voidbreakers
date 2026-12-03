import type { CardCatalog, MatchEvent } from '../../engine/index';
import type { EntityRef } from '../../effects/index';

type StatusEvent = Extract<MatchEvent, { type: 'statusGained' | 'statusLost' }>;
export type StatusKind = 'freeze' | 'thaw' | 'shieldPop' | 'shieldGain' | 'smoke' | 'taunt' | 'statusFlash';
export type MechanicItem =
  | { kind: StatusKind; event: StatusEvent }
  | { kind: 'draw' | 'burn'; event: Extract<MatchEvent, { type: 'cardDrawn' | 'cardBurned' }>; delay: number }
  | { kind: 'fatigue'; event: Extract<MatchEvent, { type: 'fatigueDamage' }> }
  | { kind: 'projectile'; event: Extract<MatchEvent, { type: 'cardPlayed' }> }
  | { kind: 'wave'; event: Extract<MatchEvent, { type: 'cardPlayed' }>; players: number[] }
  | { kind: 'power'; event: Extract<MatchEvent, { type: 'heroPowerUsed' }> }
  | { kind: 'armor'; event: Extract<MatchEvent, { type: 'armorGained' | 'armorLost' }> }
  | { kind: 'weaponBreak'; event: Extract<MatchEvent, { type: 'weaponDestroyed' }> };
export function statusKind(event: StatusEvent): StatusKind {
  if (event.status === 'frozen') {
    if (event.type === 'statusGained') return 'freeze';
    if (event.reason === 'expired') return 'thaw';
  }
  if (event.status === 'divineShield') {
    if (event.type === 'statusGained') return 'shieldGain';
    if (event.reason === 'consumed') return 'shieldPop';
  }
  if (event.status === 'stealth' && event.type === 'statusLost') return 'smoke';
  if (event.status === 'taunt' && event.type === 'statusGained') return 'taunt';
  return 'statusFlash';
}
export function affectedCharacter(event: MatchEvent): EntityRef | undefined {
  switch (event.type) {
    case 'heroDamaged': return { kind: 'hero', player: event.player };
    case 'minionDamaged': case 'healed': case 'statusGained': case 'statusLost': return event.target;
  }
}
export function mechanicItem(event: MatchEvent, following: readonly MatchEvent[], catalog: CardCatalog): MechanicItem | undefined {
  switch (event.type) {
    case 'statusGained': case 'statusLost': return { kind: statusKind(event), event };
    case 'cardDrawn': return { kind: 'draw', event, delay: 0 };
    case 'cardBurned': return { kind: 'burn', event, delay: 0 };
    case 'fatigueDamage': return { kind: 'fatigue', event };
    case 'heroPowerUsed': return { kind: 'power', event };
    case 'armorGained': return event.amount > 0 ? { kind: 'armor', event } : undefined;
    case 'weaponDestroyed': return { kind: 'weaponBreak', event };
    case 'cardPlayed': {
      if (catalog.get(event.card.cardId)?.type !== 'spell') return;
      if (event.target) return { kind: 'projectile', event };
      const end = following.findIndex(e => e.type === 'spellResolved');
      const targets = following.slice(0, end < 0 ? following.length : end).flatMap(e => affectedCharacter(e) ?? []);
      const unique = new Set(targets.map(t => `${t.kind}-${t.player}-${t.instanceId ?? ''}`));
      if (unique.size >= 3) return { kind: 'wave', event, players: [...new Set(targets.map(t => t.player))] };
    }
  }
}
