import type { CardDef } from '../types/cards';
import type { Effect } from '../types/effects';
import type { TargetSpec } from '../types/entities';
import { filterText, splitTargetText, targetText } from './targets';
import { armorText, conditionText, countedText, modificationText, valueText } from './values';
import { durationText, lowerFirst, sentence, signed, statusNames } from './words';
import { prefixEffects } from './triggers';

export interface TextContext {
  lookup?: ((cardId: string) => CardDef | undefined) | undefined;
  sourceType?: CardDef['type'];
  pronoun?: boolean;
  delayed?: boolean;
}
const damageForms = ['урон', 'урона', 'урона'] as const;
const armorForms = ['брони', 'брони', 'брони'] as const;
const bare = (text: string): string => text.replace(/\.$/, '');
const target = (spec: TargetSpec, ctx: TextContext, accusative = false): string =>
  ctx.pronoun && typeof spec !== 'string' && spec.type === 'chosen'
    ? accusative ? 'его' : 'ему' : targetText(spec, accusative ? 'accusative' : 'dative');

type TextHandlers = { [K in Effect['type']]: (effect: Extract<Effect, { type: K }>, ctx: TextContext) => string };
const handlers: TextHandlers = {
  damage: (e, ctx) => {
    const armor = typeof e.amount === 'object' && e.amount.type === 'armor' ? e.amount : undefined;
    const amount = armor ? `урон, равный ${armorText(armor)}` : countedText(e.amount, damageForms);
    if (e.split) return `Нанесите ${amount}, ${armor ? 'распределённый' : 'распределённых'} случайным образом между ${splitTargetText(e.target)}${armor?.max === undefined ? '' : ` (не больше ${armor.max})`}`;
    let to = target(e.target, ctx);
    if (ctx.delayed && typeof e.target !== 'string' && e.target.type === 'all' && e.target.filter.kind === 'character'
        && e.target.filter.side === 'enemy' && e.target.filter.status === 'frozen'
        && Object.keys(e.target.filter).length === 3) to = 'каждому замороженному врагу';
    return armor ? `Нанесите ${to} ${amount}${armor.max === undefined ? '' : ` (не больше ${armor.max})`}`
      : ctx.pronoun && typeof e.target !== 'string' && e.target.type === 'chosen'
        ? `Нанесите ${to} ${amount}` : `Нанесите ${amount} ${to}`;
  },
  heal: (e, ctx) => `Восстановите ${valueText(e.amount)} здоровья ${target(e.target, ctx)}`,
  gainArmor: (e) => `Получите ${countedText(e.amount, armorForms)}`,
  loseArmor: (e) => typeof e.amount === 'object' && e.amount.type === 'armor' && e.amount.of === 'friendly'
      && e.amount.multiplier === 0.5 && e.amount.max === undefined
    ? 'Потеряйте половину брони' : `Потеряйте ${countedText(e.amount, armorForms)}`,
  draw: (e) => e.count === 1 ? 'Возьмите карту' : `Возьмите ${countedText(e.count, ['карту', 'карты', 'карт'])}`,
  destroy: (e, ctx) => `Уничтожьте ${target(e.target, ctx, true)}`,
  modifyStat: (e) => {
    if (e.stat === 'tempMana' && e.op === 'add' && e.target === 'friendlyPlayer') {
      return `Получите ${valueText(e.value)} временной маны ${durationText(e.duration)}`.trim();
    }
    if (e.target === 'eventTarget' && e.stat === 'cost' && e.op === 'add' && typeof e.value === 'number' && e.value < 0) {
      return `Оно стоит на ${Math.abs(e.value)} меньше ${durationText(e.duration)}`.trim();
    }
    const receives = e.op === 'add' && (e.stat === 'attack' || e.stat === 'health');
    const subject = targetText(e.target, receives ? 'nominative' : 'dative');
    const plural = typeof e.target !== 'string' && e.target.type === 'all';
    return `${subject}${receives ? plural ? ' получают' : ' получает' : ''} ${modificationText(e.stat, e.op, e.value)} ${durationText(e.duration)}`.trim();
  },
  addStatus: (e, ctx) => e.status === 'frozen'
    ? `Заморозьте ${target(e.target, ctx, true)} ${durationText(e.duration)}`.trim()
    : `Дайте статус «${statusNames[e.status]}» цели: ${target(e.target, ctx)} ${durationText(e.duration)}`.trim(),
  removeStatus: (e, ctx) => `Снимите статус «${statusNames[e.status]}» с цели: ${target(e.target, ctx)}`,
  summon: (e, ctx) => `Призовите ${e.count === 1 ? 'существо' : countedText(e.count, ['существо', 'существа', 'существ'])} «${ctx.lookup?.(e.cardId)?.name ?? e.cardId}»`,
  createCard: (e, ctx) => {
    const card = e.cardId === undefined ? `случайную карту из [${e.pool.join(', ')}]` : `карту «${ctx.lookup?.(e.cardId)?.name ?? e.cardId}»`;
    const position = e.position ? ` (${({ top: 'наверх', bottom: 'вниз', random: 'случайная позиция' })[e.position]})` : '';
    return `Добавьте ${card} ${e.zone === 'hand' ? 'в руку' : 'в колоду'}${position}`;
  },
  destroyWeapon: (e) => `Уничтожьте ${e.side === 'friendly' ? 'ваше оружие' : 'оружие противника'}`,
  addTrigger: (e, ctx) => {
    const delayed = e.owner === 'player' && e.once && ['turnStart', 'turnEnd'].includes(e.ability.trigger.on)
      && e.ability.trigger.whose === 'friendly' && !e.ability.trigger.who && !e.ability.trigger.targetKind
      && (!e.ability.trigger.activeIn || sameData(e.ability.trigger.activeIn, ['board']));
    const effects = describeEffects(e.ability.effects, { ...ctx, delayed });
    const ability = bare(prefixEffects(e.ability.trigger, effects, ctx.sourceType, delayed));
    return delayed ? ability : `Дайте ${e.owner === 'source' ? 'источнику' : 'себе'} ${e.once ? 'одноразовую' : 'постоянную'} способность «${ability}»`;
  },
  if: (e, ctx) => {
    const condition = conditionText(e.condition);
    const pronoun = e.condition.type === 'targetMatches' && condition === 'персонаж заморожен';
    const then = bare(describeEffects(e.then, { ...ctx, pronoun }));
    const otherwise = bare(describeEffects(e.else ?? [], { ...ctx, pronoun }));
    if (!then && !otherwise) return '';
    return `Если ${condition}, ${lowerFirst(then)}${otherwise ? `, иначе ${lowerFirst(otherwise)}` : ''}`;
  },
  discover: (e, ctx) => {
    const kind = e.pool.cardType ?? 'card';
    const noun = filterText({ kind: 'card', ...e.pool }, 'accusative');
    const then = describeEffects(e.then ?? [], ctx);
    const followup = kind === 'spell' || kind === 'weapon' ? then : then.replace(/^Оно /, kind === 'card' ? 'Она ' : 'Оно ');
    return `Раскопайте ${noun}${followup ? `. ${bare(followup)}` : ''}`;
  },
};

export function sameData(a: unknown, b: unknown): boolean {
  const canonical = (value: unknown): string => {
    if (!value || typeof value !== 'object') return JSON.stringify(value);
    return Object.entries(value).sort(([x], [y]) => x.localeCompare(y))
      .map(([key, item]) => `${key}:${canonical(item)}`).join('|');
  };
  return canonical(a) === canonical(b);
}

export function describeEffects(effects: readonly Effect[], ctx: TextContext = {}): string {
  const parts: string[] = [];
  for (let i = 0; i < effects.length; i++) {
    const effect = effects[i]!;
    const next = effects[i + 1];
    if (effect.type === 'damage' && !effect.split
        && (typeof effect.target === 'string' || effect.target.type !== 'random') && next?.type === 'addStatus'
        && next.status === 'frozen' && sameData(effect.target, next.target) && typeof effect.amount === 'number') {
      const all = typeof effect.target !== 'string' && effect.target.type === 'all';
      const damage = all ? `${handlers.damage(effect, ctx)} и заморозьте их`
        : `Нанесите ${countedText(effect.amount, damageForms)} и заморозьте ${target(effect.target, ctx, true)}`;
      parts.push(sentence(`${damage} ${durationText(next.duration)}`));
      i++;
    } else if (effect.type === 'modifyStat' && next?.type === 'modifyStat'
        && effect.stat === 'attack' && next.stat === 'health' && effect.op === 'add' && next.op === 'add'
        && typeof effect.value === 'number' && typeof next.value === 'number' && sameData(effect.value, next.value)
        && sameData(effect.target, next.target) && sameData(effect.duration, next.duration)
        && (typeof effect.target === 'string' || effect.target.type !== 'random')) {
      const plural = typeof effect.target !== 'string' && effect.target.type === 'all';
      parts.push(sentence(`${targetText(effect.target, 'nominative')} ${plural ? 'получают' : 'получает'} ${signed(effect.value)}/${signed(next.value)} ${durationText(effect.duration)}`));
      i++;
    } else {
      parts.push(sentence(handlers[effect.type](effect as never, ctx)));
    }
  }
  return parts.join(' ');
}
