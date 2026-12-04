import { keywordText } from './keywords';
import type { Ability, CardDef } from '../types/cards';
import type { Effect } from '../types/effects';
import type { TargetSpec } from '../types/entities';
import { filterText, singleSplitTarget, splitTargetText, targetText } from './targets';
import { armorText, conditionText, countedText, resourceText } from './values';
import { durationText, lowerFirst, sentence, signed, statusNames } from './words';
import { poolSummonText, summonText, transformText } from './summon';
import { isSourceAttack, prefixEffects } from './triggers';
import { addKeywordText, buffTarget, modifyStatText } from './stats';
import { controlText } from './control';

export interface TextContext {
  lookup?: ((cardId: string) => CardDef | undefined) | undefined;
  sourceType?: CardDef['type'];
  pronoun?: boolean;
  delayed?: boolean;
  eventNoun?: 'Она' | 'Оно';
  weaponHeroAttack?: boolean;
  triggered?: boolean;
}
const damageForms = ['ед. урона', 'ед. урона', 'ед. урона'] as const;
const bare = (text: string): string => text.replace(/\.$/, '');
const target = (spec: TargetSpec, ctx: TextContext, accusative = false): string =>
  ctx.pronoun && typeof spec !== 'string' && spec.type === 'chosen'
    ? accusative ? 'его' : 'ему' : targetText(spec, accusative ? 'accusative' : 'dative');

type TextHandlers = { [K in Effect['type']]: (effect: Extract<Effect, { type: K }>, ctx: TextContext) => string };
const handlers: TextHandlers = {
  damage: (e, ctx) => {
    const armor = typeof e.amount === 'object' && e.amount.type === 'armor' ? e.amount : undefined;
    const targetStat = typeof e.amount === 'object' && e.amount.type === 'targetStat' ? e.amount : undefined;
    const amount = armor ? `урон, равный ${armorText(armor)}`
      : targetStat ? `урон, равный ${targetStat.stat === 'health' ? 'текущему здоровью выбранной цели' : 'его атаке'}` : countedText(e.amount, damageForms);
    if (e.split && e.amount === 1) return `Нанесите ${amount} ${singleSplitTarget(e.target)}`;
    if (e.split) return `Нанесите ${amount}, ${armor || targetStat ? 'распределённый' : 'распределённые'} случайным образом между ${splitTargetText(e.target)}${armor?.max === undefined ? '' : ` (не больше ${armor.max})`}`;
    let to = target(e.target, ctx);
    if (ctx.delayed && typeof e.target !== 'string' && e.target.type === 'all' && e.target.filter.kind === 'character'
        && e.target.filter.side === 'enemy' && e.target.filter.status === 'frozen'
        && Object.keys(e.target.filter).length === 3) to = 'каждому замороженному врагу';
    if (targetStat) return `Нанесите ${amount}, ${to}`;
    return armor ? `Нанесите ${to} ${amount}${armor.max === undefined ? '' : ` (не больше ${armor.max})`}`
      : ctx.pronoun && typeof e.target !== 'string' && e.target.type === 'chosen'
        ? `Нанесите ${to} ${amount}` : `Нанесите ${amount} ${to}`;
  },
  heal: (e, ctx) => {
    const amount = resourceText(e.amount, 'здоровья');
    if (ctx.weaponHeroAttack && e.target === 'friendlyHero') return `Восстановите ему ${amount}`;
    const recipient = target(e.target, ctx);
    return typeof e.amount === 'object' && e.amount.type === 'armor'
      ? `Восстановите ${recipient} ${amount}` : `Восстановите ${amount} ${recipient}`;
  },
  gainArmor: (e) => `Получите ${resourceText(e.amount, 'брони')}`,
  loseArmor: (e) => typeof e.amount === 'object' && e.amount.type === 'armor' && e.amount.of === 'friendly'
      && e.amount.multiplier === 0.5 && e.amount.max === undefined
    ? 'Потеряйте половину брони' : `Потеряйте ${resourceText(e.amount, 'брони')}`,
  draw: (e) => e.count === 1 ? 'Возьмите карту' : `Возьмите ${countedText(e.count, ['карту', 'карты', 'карт'])}`,
  copyFromDeck: (e) => `Скопируйте ${countedText(e.count, ['случайную карту', 'случайные карты', 'случайных карт'])} из ${e.side === 'enemy' ? 'колоды соперника' : 'вашей колоды'} и положите ${e.count === 1 ? 'её' : 'их'} в вашу руку`,
  gainManaCrystal: () => 'Вы получаете пустой кристалл маны',
  discard: (e) => {
    if (e.count === 1) return 'Сбросьте случайную карту';
    if (e.count === 2) return 'Сбросьте две случайные карты';
    return `Сбросьте ${countedText(e.count, ['случайную карту', 'случайные карты', 'случайных карт'])}`;
  },
  destroy: (e, ctx) => `Уничтожьте ${target(e.target, ctx, true)}`,
  takeControl: (e) => controlText(e.target),
  modifyStat: modifyStatText,
  addKeyword: addKeywordText,
  addStatus: (e, ctx) => e.status === 'frozen'
    ? `Заморозьте ${target(e.target, ctx, true)} ${durationText(e.duration)}`.trim()
    : `Дайте ${target(e.target, ctx)} «${statusNames[e.status]}» ${durationText(e.duration)}`.trim(),
  removeStatus: (e, ctx) => e.status === 'frozen'
    ? `Снимите статус «${statusNames[e.status]}» с цели: ${target(e.target, ctx)}`
    : `Снимите «${statusNames[e.status]}» с ${targetText(e.target, 'genitive')}`,
  equipWeapon: (e, ctx) => {
    const card = ctx.lookup?.(e.cardId);
    const stats = card?.attack !== undefined && card.durability !== undefined
      ? ` ${card.attack}/${card.durability}` : '';
    return `Экипируйте ${card?.name ?? e.cardId}${stats}`;
  },
  transform: (e, ctx) => transformText(targetText(e.target, 'accusative', true), e.cardId, ctx.lookup),
  summon: (e, ctx) => e.pool ? poolSummonText(e.pool, e.count ?? 1, e.distinct ?? false, ctx.lookup)
    : summonText(e.count, e.cardId, ctx.lookup),
  createCard: (e, ctx) => {
    const card = e.cardId === undefined ? `случайную карту из [${e.pool.join(', ')}]` : `карту «${ctx.lookup?.(e.cardId)?.name ?? e.cardId}»`;
    const position = e.position ? ` (${({ top: 'наверх', bottom: 'вниз', random: 'случайная позиция' })[e.position]})` : '';
    return `Добавьте ${card} ${e.zone === 'hand' ? 'в руку' : 'в колоду'}${position}`;
  },
  destroyWeapon: (e) => `Уничтожьте ${e.side === 'friendly' ? 'ваше оружие' : 'оружие противника'}`,
  addTrigger: (e, ctx) => {
    const delayed = e.owner === 'player' && e.once && ['turnStart', 'turnEnd'].includes(e.ability.trigger.on)
      && e.ability.trigger.whose === 'friendly' && !e.ability.trigger.tribe && !e.ability.trigger.who && !e.ability.trigger.targetKind
      && (!e.ability.trigger.activeIn || sameData(e.ability.trigger.activeIn, ['board']));
    const ability = bare(describeAbility(e.ability, { ...ctx, delayed }));
    return delayed ? ability : `Дайте ${e.owner === 'source' ? 'источнику' : 'себе'} ${e.once ? 'одноразовую' : 'постоянную'} способность «${ability}»`;
  },
  if: (e, ctx) => {
    const condition = conditionText(e.condition);
    const thenEffect = e.then[0];
    const elseEffect = e.else?.[0];
    if (e.then.length === 1 && e.else?.length === 1 && thenEffect && elseEffect) {
      const override = e.condition.type === 'targetDied' ? undefined : numericOverride(thenEffect, elseEffect);
      if (override !== undefined) {
        return `${describeEffects([elseEffect], ctx)} Если ${condition} — ${override}`;
      }
    }
    const pronoun = e.condition.type === 'targetMatches' && condition === 'персонаж заморожен';
    const then = bare(describeEffects(e.then, { ...ctx, pronoun }));
    const otherwise = bare(describeEffects(e.else ?? [], { ...ctx, pronoun }));
    if (!then && !otherwise) return '';
    return `Если ${condition}, ${lowerFirst(then)}${otherwise ? `, иначе ${lowerFirst(otherwise)}` : ''}`;
  },
  chooseOne: (e, ctx) => `Выберите эффект: ${e.options.map(option =>
    bare(describeEffects(option.effects, ctx))).join('; или ')}`,
  discover: (e, ctx) => {
    const kind = e.pool.cardType ?? 'card';
    const noun = filterText({ kind: 'card', ...e.pool }, 'accusative');
    const followup = describeEffects(e.then ?? [], { ...ctx,
      eventNoun: kind === 'card' || kind === 'heroPower' ? 'Она' : 'Оно' });
    return `Раскопайте ${noun}${followup ? `. ${bare(followup)}` : ''}`;
  },
};

export function describeAbility(ability: Ability, ctx: TextContext): string {
  const weaponHeroAttack = ctx.sourceType === 'weapon' && isSourceAttack(ability.trigger);
  const effects = describeEffects(ability.effects, { ...ctx, weaponHeroAttack, triggered: ability.trigger.on !== 'spell' });
  return prefixEffects(ability.trigger, effects, ctx.sourceType, ctx.delayed);
}

function numericPart(effect: Effect) {
  if ('amount' in effect) {
    const { amount, ...operation } = effect;
    return { number: amount, operation };
  }
  if ('count' in effect) {
    const { count, ...operation } = effect;
    return { number: count, operation };
  }
  if ('value' in effect) {
    const { value, ...operation } = effect;
    return { number: value, operation };
  }
}

function numericOverride(thenEffect: Effect, elseEffect: Effect): number | undefined {
  const then = numericPart(thenEffect);
  const otherwise = numericPart(elseEffect);
  if (typeof then?.number !== 'number' || typeof otherwise?.number !== 'number'
      || then.number === otherwise.number || !sameData(then.operation, otherwise.operation)) return;
  // Single-point split damage names a different recipient than distributed damage.
  if (thenEffect.type === 'damage' && thenEffect.split && (then.number === 1 || otherwise.number === 1)) return;
  return then.number;
}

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
    const damage = effect.type === 'damage' ? effect : next?.type === 'damage' ? next : undefined;
    const freeze = effect.type === 'addStatus' ? effect : next?.type === 'addStatus' ? next : undefined;
    if (damage && freeze?.status === 'frozen' && !damage.split
        && (typeof damage.target === 'string' || damage.target.type !== 'random')
        && sameData(damage.target, freeze.target)) {
      const multiple = typeof damage.target !== 'string' && ['all', 'chosenAndAdjacent'].includes(damage.target.type);
      const pronoun = multiple ? 'их' : 'его';
      const amount = typeof damage.amount === 'number' ? countedText(damage.amount, damageForms)
        : undefined;
      const to = multiple ? 'им' : 'ему';
      const per = multiple ? 'по ' : '';
      const first = effect.type === 'damage';
      const phrase = first
        ? `${amount ? `Нанесите ${target(damage.target, ctx)} ${per}${amount}` : handlers.damage(damage, ctx)} и заморозьте ${pronoun} ${durationText(freeze.duration)}`
        : `${handlers.addStatus(freeze, ctx)}, затем ${lowerFirst(amount
          ? `Нанесите ${to} ${per}${amount}` : handlers.damage(damage, ctx))}`;
      parts.push(sentence(phrase));
      i++;
    } else if (effect.type === 'modifyStat' && next?.type === 'modifyStat'
        && effect.stat === 'attack' && next.stat === 'health' && effect.op === 'add' && next.op === 'add'
        && typeof effect.value === 'number' && typeof next.value === 'number'
        && sameData(effect.target, next.target) && sameData(effect.duration, next.duration)
        && (typeof effect.target === 'string' || effect.target.type !== 'random')) {
      const third = effects[i + 2];
      const keyword = third?.type === 'addKeyword' && sameData(effect.target, third.target)
        && sameData(effect.duration, third.duration) ? third : undefined;
      const subject = effect.target === 'source' && ctx.triggered ? 'получает' : buffTarget(effect.target, true, ctx, !!keyword);
      parts.push(sentence(`${subject} ${signed(effect.value)}/${signed(next.value)}${keyword ? ` и ${keywordText(keyword.keyword)}` : ''} ${durationText(effect.duration)}`));
      i += keyword ? 2 : 1;
    } else {
      parts.push(sentence(handlers[effect.type](effect as never, ctx)));
    }
  }
  return parts.join(' ');
}
