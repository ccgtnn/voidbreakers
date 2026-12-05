import type { EntityRef, Trigger } from '../../effects/index';
import type { MatchState } from '../state';
import type { CardCatalog } from '../entities/types';
import type { MatchEvent } from '../events';
import { sameEntity } from '../entities/resolve';
import type { TriggerSource } from './sources';
import { currentReference } from '../entities/reference';

interface Signal { on: Trigger['on']; subject?: EntityRef | undefined; target?: EntityRef; player: 0 | 1 }
function signal(event: MatchEvent, on: Trigger['on']): Signal | undefined {
  switch (event.type) {
    case 'healed': return { on: 'healed', subject: event.target, target: event.target, player: event.target.player };
    case 'secretRevealed': {
      const target: EntityRef = { kind: 'card', player: event.player, instanceId: event.card.instanceId, zone: 'graveyard' };
      return { on: 'secretRevealed', subject: target, target, player: event.player };
    }
    case 'minionDamaged': case 'heroDamaged': {
      if (on !== 'damaged' && on !== 'dealtDamage') return;
      const target: EntityRef = event.type === 'heroDamaged' ? { kind: 'hero', player: event.player } : event.target;
      const subject = on === 'damaged' ? target : event.source;
      return { on, subject, target, player: subject?.player ?? target.player };
    }
    case 'attackDeclared': return { on: 'beforeAttack', subject: event.attacker, target: event.defender, player: event.attacker.player };
    case 'attackCompleted': return { on: 'afterAttack', subject: event.attacker, target: event.defender, player: event.attacker.player };
    case 'spellResolved': return { on: 'afterSpell', player: event.player };
    case 'turnStarted': return { on: 'turnStart', player: event.player };
    case 'turnEnded': return { on: 'turnEnd', player: event.player };
    case 'cardDrawn': case 'cardPlayed': {
      const target: EntityRef = { kind: 'card', player: event.player, instanceId: event.card.instanceId };
      return { on: event.type, subject: target, target, player: event.player };
    }
    case 'minionSummoned': return { on: event.type, subject: event.target, target: event.target, player: event.player };
    case 'minionDied': {
      const target: EntityRef = { kind: 'minion', player: event.player, instanceId: event.instanceId };
      return { on: event.type, subject: target, target, player: event.player };
    }
  }
}

export function matchTrigger(entry: TriggerSource, event: MatchEvent, state: MatchState, catalog: CardCatalog): { target?: EntityRef } | undefined {
  const trigger = entry.ability.trigger;
  if (trigger.on === 'dealtDamage' && entry.source.kind === 'weapon'
      && (event.type === 'minionDamaged' || event.type === 'heroDamaged')
      && event.sourceType === 'heroPower') return;
  const value = signal(event, trigger.on);
  if (!value || value.on !== trigger.on || entry.silenced()) return;
  if (value.subject?.kind === 'minion' && trigger.on === 'dealtDamage') {
    value.subject = currentReference(state, value.subject);
    value.player = value.subject.player;
  }
  if (trigger.tribe) {
    const owner = value.subject && state.players[value.subject.player];
    const subject = owner && [...owner.board, ...owner.hand, ...owner.deck, ...owner.graveyard]
      .find(entity => entity.instanceId === value.subject?.instanceId);
    const cardId = event.type === 'minionDied' ? event.cardId : subject?.cardId;
    const card = cardId ? catalog.get(cardId) : undefined;
    if (card?.type !== 'minion' || !card.tribes?.includes(trigger.tribe)) return;
  }
  const owner = entry.source;
  if (trigger.whose && trigger.whose !== 'any'
    && (value.player === owner.player) !== (trigger.whose === 'friendly')) return;
  if (value.subject) {
    const who = trigger.who ?? 'source';
    const self: EntityRef = owner.kind === 'weapon' ? { kind: 'hero', player: owner.player } : owner;
    // Card events retain card identity even after that card becomes a board entity.
    const isSelf = sameEntity(self, value.subject) || (self.instanceId !== undefined
      && self.instanceId === value.subject.instanceId && self.player === value.subject.player);
    if (who === 'source' && !isSelf) return;
    if ((trigger.on === 'cardPlayed' || trigger.on === 'minionSummoned')
        && (who === 'friendly' || who === 'any') && isSelf) return;
    if ((who === 'friendly' || who === 'enemy')
      && (value.subject.player === owner.player) !== (who === 'friendly')) return;
  } else if (trigger.on === 'damaged' || trigger.on === 'dealtDamage') return;
  if (trigger.targetKind && (!value.target || (trigger.targetKind === 'character'
    ? !['minion', 'hero'].includes(value.target.kind) : trigger.targetKind !== value.target.kind))) return;
  return value.target ? { target: value.target } : {};
}
