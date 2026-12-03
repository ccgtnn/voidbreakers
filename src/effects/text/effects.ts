import { keywordText } from './keywords';
import type { Ability, CardDef } from '../types/cards';
import type { Effect } from '../types/effects';
import type { TargetSpec } from '../types/entities';
import { filterKind, filterText, singleSplitTarget, splitTargetText, targetText } from './targets';
import { armorText, conditionText, countedText, modificationText, resourceText, setStatText, valueText } from './values';
import { durationText, lowerFirst, sentence, signed, statusNames } from './words';
import { summonText } from './summon';
import { isSourceAttack, prefixEffects } from './triggers';

export interface TextContext {
  lookup?: ((cardId: string) => CardDef | undefined) | undefined;
  sourceType?: CardDef['type'];
  pronoun?: boolean;
  delayed?: boolean;
  eventNoun?: 'Она' | 'Оно';
  weaponHeroAttack?: boolean;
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
    const amount = armor ? `урон, равный ${armorText(armor)}` : countedText(e.amount, damageForms);
    if (e.split && e.amount === 1) return `Нанесите ${amount} ${singleSplitTarget(e.target)}`;
    if (e.split) return `Нанесите ${amount}, ${armor ? 'распределённый' : 'распределённые'} случайным образом между ${splitTargetText(e.target)}${armor?.max === undefined ? '' : ` (не больше ${armor.max})`}`;
    let to = target(e.target, ctx);
    if (ctx.delayed && typeof e.target !== 'string' && e.target.type === 'all' && e.target.filter.kind === 'character'
        && e.target.filter.side === 'enemy' && e.target.filter.status === 'frozen'
        && Object.keys(e.target.filter).length === 3) to = 'каждому замороженному врагу';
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
  destroy: (e, ctx) => `Уничтожьте ${target(e.target, ctx, true)}`,
  modifyStat: (e, ctx) => {
    if (e.op === 'set') {
      const possessive = e.target === 'eventTarget';
      const owner = possessive ? ctx.eventNoun === 'Она' ? 'её' : 'его' : targetText(e.target, 'genitive');
      return `${setStatText(e.stat, owner, e.value, possessive)} ${durationText(e.duration)}`.trim();
    }
    if (e.stat === 'tempMana' && e.op === 'add' && e.target === 'friendlyPlayer') {
      return `Получите ${countedText(e.value, ['кристалл', 'кристалла', 'кристаллов'])} маны ${durationText(e.duration)}`.trim();
    }
    if (e.target === 'eventTarget' && e.stat === 'cost' && e.op === 'add' && typeof e.value === 'number' && e.value < 0) {
      return `${ctx.eventNoun ?? 'Оно'} стоит на ${Math.abs(e.value)} меньше ${durationText(e.duration)}`.trim();
    }
    const receives = e.op === 'add' && (e.stat === 'attack' || e.stat === 'health');
    return `${buffTarget(e.target, receives, ctx)} ${modificationText(e.stat, e.op, e.value)} ${durationText(e.duration)}`.trim();
  },
  addKeyword: (e) => {
    const plural = typeof e.target !== 'string' && (e.target.type === 'all' || e.target.type === 'random' && e.target.count !== 1);
    const chosen = selectedPrefix(e.target);
    return `${chosen}${targetText(e.target, 'nominative')} ${plural ? 'получают' : 'получает'} ${keywordText(e.keyword)} ${durationText(e.duration)}`.trim();
  },
  addStatus: (e, ctx) => e.status === 'frozen'
    ? `Заморозьте ${target(e.target, ctx, true)} ${durationText(e.duration)}`.trim()
    : `Дайте статус «${statusNames[e.status]}» цели: ${target(e.target, ctx)} ${durationText(e.duration)}`.trim(),
  removeStatus: (e, ctx) => `Снимите статус «${statusNames[e.status]}» с цели: ${target(e.target, ctx)}`,
  equipWeapon: (e, ctx) => {
    const card = ctx.lookup?.(e.cardId);
    const stats = card?.attack !== undefined && card.durability !== undefined
      ? ` ${card.attack}/${card.durability}` : '';
    return `Экипируйте ${card?.name ?? e.cardId}${stats}`;
  },
  summon: (e, ctx) => summonText(e.count, e.cardId, ctx.lookup),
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
    const pronoun = e.condition.type === 'targetMatches' && condition === 'персонаж заморожен';
    const then = bare(describeEffects(e.then, { ...ctx, pronoun }));
    const otherwise = bare(describeEffects(e.else ?? [], { ...ctx, pronoun }));
    if (!then && !otherwise) return '';
    return `Если ${condition}, ${lowerFirst(then)}${otherwise ? `, иначе ${lowerFirst(otherwise)}` : ''}`;
  },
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
  const effects = describeEffects(ability.effects, { ...ctx, weaponHeroAttack });
  return prefixEffects(ability.trigger, effects, ctx.sourceType, ctx.delayed);
}

function selectedPrefix(target: TargetSpec): string {
  if (typeof target === 'string' || target.type !== 'chosen') return '';
  const kind = filterKind(target.filter);
  return kind === 'card' || kind === 'heroPower' ? 'Выбранная '
    : ['minion', 'spell', 'weapon'].includes(kind) ? 'Выбранное ' : 'Выбранный ';
}

function buffTarget(spec: TargetSpec, receives: boolean, ctx: TextContext): string {
  if (typeof spec !== 'string' && ['chosen', 'chosenAndAdjacent'].includes(spec.type)) {
    return `Дайте ${targetText(spec)}`;
  }
  if (spec === 'eventTarget' && ctx.eventNoun) return `${ctx.eventNoun}${receives ? ' получает' : ''}`;
  const plural = typeof spec !== 'string' && (spec.type === 'all' || spec.type === 'random' && spec.count !== 1);
  return `${targetText(spec, receives ? 'nominative' : 'dative')}${receives ? plural ? ' получают' : ' получает' : ''}`;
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
        && typeof effect.value === 'number' && typeof next.value === 'number' && sameData(effect.value, next.value)
        && sameData(effect.target, next.target) && sameData(effect.duration, next.duration)
        && (typeof effect.target === 'string' || effect.target.type !== 'random')) {
      const third = effects[i + 2];
      const keyword = third?.type === 'addKeyword' && sameData(effect.target, third.target)
        && sameData(effect.duration, third.duration) ? third : undefined;
      const subject = keyword && typeof effect.target !== 'string' && effect.target.type === 'chosen'
        ? `${selectedPrefix(effect.target)}${targetText(effect.target, 'nominative')} получает` : buffTarget(effect.target, true, ctx);
      parts.push(sentence(`${subject} ${signed(effect.value)}/${signed(next.value)}${keyword ? ` и ${keywordText(keyword.keyword)}` : ''} ${durationText(effect.duration)}`));
      i += keyword ? 2 : 1;
    } else {
      parts.push(sentence(handlers[effect.type](effect as never, ctx)));
    }
  }
  return parts.join(' ');
}
