import type { Filter, TargetSpec } from '../types/entities';
import { plural as quantityForm } from './quantity';
import { keywordNames, lowerFirst, statusNames } from './words';

export type Case = 'accusative' | 'dative' | 'nominative' | 'genitive';
// Singular accusative/dative/nominative/genitive, then plural in the same order.
const nouns = {
  beast: ['Зверя', 'Зверю', 'Зверь', 'Зверя', 'Зверей', 'Зверям', 'Звери', 'Зверей'],
  mech: ['Механизм', 'Механизму', 'Механизм', 'Механизма', 'Механизмы', 'Механизмам', 'Механизмы', 'Механизмов'],
  minion: ['существо', 'существу', 'существо', 'существа', 'существ', 'существам', 'существа', 'существ'],
  hero: ['героя', 'герою', 'герой', 'героя', 'героев', 'героям', 'герои', 'героев'],
  character: ['персонажа', 'персонажу', 'персонаж', 'персонажа', 'персонажей', 'персонажам', 'персонажи', 'персонажей'],
  card: ['карту', 'карте', 'карта', 'карты', 'карты', 'картам', 'карты', 'карт'],
  player: ['игрока', 'игроку', 'игрок', 'игрока', 'игроков', 'игрокам', 'игроки', 'игроков'],
  weapon: ['оружие', 'оружию', 'оружие', 'оружия', 'оружия', 'оружиям', 'оружия', 'оружий'],
  spell: ['заклинание', 'заклинанию', 'заклинание', 'заклинания', 'заклинания', 'заклинаниям', 'заклинания', 'заклинаний'],
  heroPower: ['силу героя', 'силе героя', 'сила героя', 'силы героя', 'силы героя', 'силам героя', 'силы героя', 'сил героя'],
} as const;
const cases: Record<Case, number> = { accusative: 0, dative: 1, nominative: 2, genitive: 3 };
const adjectives = {
  adjacent: ['соседнее', 'соседнему', 'соседнее', 'соседнего', 'соседних', 'соседним', 'соседние', 'соседних'],
  chosen: ['выбранное', 'выбранному', 'выбранное', 'выбранного', 'выбранных', 'выбранным', 'выбранные', 'выбранных'],
  enemy: ['вражеское', 'вражескому', 'вражеское', 'вражеского', 'вражеских', 'вражеским', 'вражеские', 'вражеских'],
  friendly: ['ваше', 'вашему', 'ваше', 'вашего', 'ваших', 'вашим', 'ваши', 'ваших'],
  damaged: ['раненое', 'раненому', 'раненое', 'раненого', 'раненых', 'раненым', 'раненые', 'раненых'],
  frozen: ['замороженное', 'замороженному', 'замороженное', 'замороженного', 'замороженных', 'замороженным', 'замороженные', 'замороженных'],
} as const;

function adjective(name: keyof typeof adjectives, index: number, kind: keyof typeof nouns): string {
  if (index === 4 && !isAnimate(kind)) index = 6;
  const word = adjectives[name][index]!;
  if (index >= 4 || kind === 'minion' || kind === 'spell' || kind === 'weapon') return word;
  const feminine = {
    adjacent: ['соседнюю', 'соседней', 'соседняя', 'соседней'],
    chosen: ['выбранную', 'выбранной', 'выбранная', 'выбранной'],
    enemy: ['вражескую', 'вражеской', 'вражеская', 'вражеской'],
    friendly: ['вашу', 'вашей', 'ваша', 'вашей'],
    damaged: ['раненую', 'раненой', 'раненая', 'раненой'],
    frozen: ['замороженную', 'замороженной', 'замороженная', 'замороженной'],
  };
  const masculine = {
    adjacent: ['соседнего', 'соседнему', 'соседний', 'соседнего'],
    chosen: ['выбранного', 'выбранному', 'выбранный', 'выбранного'],
    enemy: ['вражеского', 'вражескому', 'вражеский', 'вражеского'],
    friendly: ['вашего', 'вашему', 'ваш', 'вашего'],
    damaged: ['раненого', 'раненому', 'раненый', 'раненого'],
    frozen: ['замороженного', 'замороженному', 'замороженный', 'замороженного'],
  };
  if (kind === 'mech' && index === 0) index = 2;
  return (kind === 'card' || kind === 'heroPower' ? feminine : masculine)[name][index]!;
}

export const filterKind = (filter: Filter) => filter.tribe ?? (filter.kind === 'card' && filter.cardType
  ? filter.cardType : filter.kind ?? (filter.adjacentToSource ? 'minion' : 'character'));
const isAnimate = (kind: string): boolean => ['minion', 'hero', 'character', 'player', 'beast'].includes(kind);

export function eachText(filter: Filter): string {
  const kind = filterKind(filter);
  if (kind === 'mech') return 'каждый';
  return kind === 'card' || kind === 'heroPower' ? 'каждую'
    : kind === 'minion' || !isAnimate(kind) ? 'каждое' : 'каждого';
}

export function filterText(filter: Filter, grammaticalCase: Case = 'dative', plural = false): string {
  const kind = filterKind(filter);
  const index = cases[grammaticalCase] + (plural ? 4 : 0);
  const words: string[] = [];
  if (filter.adjacentToSource) words.push(adjective('adjacent', index, kind));
  const simpleNotFrozen = filter.not?.status === 'frozen' && Object.keys(filter.not).length === 1;
  const attackBelow = filter.not?.attackAtLeast !== undefined && Number.isInteger(filter.not.attackAtLeast)
    && Object.keys(filter.not).length === 1
    ? filter.not.attackAtLeast : undefined;
  if (filter.damaged !== undefined) words.push(`${filter.damaged ? '' : 'не'}${adjective('damaged', index, kind)}`);
  if (filter.status === 'frozen' || simpleNotFrozen) words.push(`${simpleNotFrozen ? 'не' : ''}${adjective('frozen', index, kind)}`);
  if (filter.excludeSource && filter.tribe) {
    words.push(plural ? ['других', 'другим', 'другие', 'других'][grammaticalCase === 'accusative' && kind === 'mech' ? 2 : cases[grammaticalCase]]!
      : ['другого', 'другому', 'другой', 'другого'][grammaticalCase === 'accusative' && kind === 'mech' ? 2 : cases[grammaticalCase]]!);
  } else if (filter.excludeSource) {
    const forms = kind === 'card' || kind === 'heroPower'
      ? ['остальную', 'остальной', 'остальная', 'остальной']
      : kind === 'minion' || !isAnimate(kind)
        ? ['остальное', 'остальному', 'остальное', 'остального']
        : ['остального', 'остальному', 'остальной', 'остального'];
    words.push(plural ? ['остальных', 'остальным', 'остальные', 'остальных'][
      grammaticalCase === 'accusative' && !isAnimate(kind) ? 2 : cases[grammaticalCase]]! : forms[index]!);
  }
  const inHand = filter.kind === 'card' && filter.zone === 'hand';
  if (!inHand && filter.side && filter.side !== 'any') words.push(adjective(filter.side, index, kind));
  words.push(nouns[kind][index]!);
  if (filter.keyword) words.push(`с ${filter.keyword === 'taunt' ? 'провокацией' : `свойством «${lowerFirst(keywordNames[filter.keyword])}»`}`);
  if (filter.attackAtLeast !== undefined) words.push(`с атакой ${filter.attackAtLeast} или больше`);
  if (attackBelow !== undefined) words.push(`с атакой ${attackBelow - 1} или меньше`);
  if (filter.status && filter.status !== 'frozen') words.push(`со статусом «${lowerFirst(statusNames[filter.status])}»`);
  if (filter.class) words.push(({ warrior: 'воина', mage: 'мага', paladin: 'паладина', hunter: 'охотника', priest: 'жреца', neutral: 'нейтрального класса' })[filter.class]);
  if (filter.zone && filter.zone !== 'board') {
    const place = { hand: 'руке', deck: 'колоде', graveyard: 'кладбище', secret: 'секретах' }[filter.zone];
    const owner = filter.side === 'friendly' ? filter.zone === 'secret' ? 'ваших ' : filter.zone === 'graveyard' ? 'вашем ' : 'вашей '
      : filter.side === 'enemy' ? filter.zone === 'secret' ? 'вражеских ' : filter.zone === 'graveyard' ? 'вражеском ' : 'вражеской ' : '';
    words.push(`в ${owner}${place}`);
  }
  if (filter.adjacentTo) words.push('рядом с указанной целью');
  if (filter.not && !simpleNotFrozen && attackBelow === undefined) words.push(`(кроме: [${filterText(filter.not, grammaticalCase, plural)}])`);
  return words.join(' ');
}

export function targetText(target: TargetSpec, grammaticalCase: Case = 'dative', showChosen = false): string {
  if (typeof target === 'string') {
    const labels: Record<typeof target, readonly string[]> = {
      source: ['это существо', 'этому существу', 'это существо', 'этого существа'],
      friendlyHero: ['вашего героя', 'вашему герою', 'ваш герой', 'вашего героя'],
      enemyHero: ['героя противника', 'герою противника', 'герой противника', 'героя противника'],
      friendlyPlayer: ['вас', 'вам', 'вы', 'вас'], enemyPlayer: ['противника', 'противнику', 'противник', 'противника'],
      eventTarget: ['его', 'ему', 'он', 'него'],
    };
    return labels[target][cases[grammaticalCase]]!;
  }
  if (target.type === 'all') {
    const all = { accusative: isAnimate(filterKind(target.filter)) ? 'всех' : 'все', dative: 'всем', nominative: '', genitive: 'всех' }[grammaticalCase];
    return `${all} ${filterText(target.filter, grammaticalCase, true)}`.trim();
  }
  if (target.type === 'random') {
    const plural = target.count !== 1;
    const kind = filterKind(target.filter);
    if (plural && (grammaticalCase === 'nominative' || grammaticalCase === 'accusative')) {
      const form = quantityForm(target.count, ['one', 'few', 'many']);
      if (form === 'one') return `${target.count} ${targetText({ ...target, count: 1 }, grammaticalCase)}`;
      const genitive = filterText(target.filter, 'genitive', true);
      const noun = grammaticalCase === 'accusative' && isAnimate(kind) || form === 'many'
        ? nouns[kind][7] : nouns[kind][3];
      return `${target.count} случайных ${genitive.replace(nouns[kind][7], noun)}`;
    }
    const forms = plural ? ['случайных', 'случайным', 'случайные', 'случайных']
      : kind === 'card' || kind === 'heroPower' ? ['случайную', 'случайной', 'случайная', 'случайной']
        : kind === 'minion' || !isAnimate(kind) && kind !== 'mech' ? ['случайное', 'случайному', 'случайное', 'случайного']
          : ['случайного', 'случайному', 'случайный', 'случайного'];
    const index = (plural && !isAnimate(kind) || kind === 'mech') && grammaticalCase === 'accusative' ? 2 : cases[grammaticalCase];
    return `${plural ? `${target.count} ` : ''}${forms[index]} ${filterText(target.filter, grammaticalCase, plural)}`;
  }
  const kind = filterKind(target.filter);
  const chosen = showChosen ? `${adjective('chosen', cases[grammaticalCase], kind)} `
    : target.type !== 'chosen' || grammaticalCase !== 'genitive' ? ''
    : kind === 'card' || kind === 'heroPower' ? 'выбранной ' : 'выбранного ';
  const base = `${chosen}${filterText(target.filter, grammaticalCase)}`;
  return target.type === 'chosenAndAdjacent'
    ? `${base} и ${{ accusative: 'соседних с ним существ', dative: 'соседним с ним существам',
      nominative: 'соседние с ним существа', genitive: 'соседних с ним существ' }[grammaticalCase]}` : base;
}

export function splitTargetText(target: TargetSpec): string {
  if (typeof target !== 'string' && target.type === 'all' && target.filter.kind === 'character'
      && target.filter.side === 'enemy' && Object.keys(target.filter).length === 2) return 'врагами';
  // «Между» takes the instrumental; plural dative shares the stem.
  return targetText(target).replace(/^всем /, '').replace(/(ам|ям|ым|им)(?=\s|$|[),])/g, '$1и');
}

export function singleSplitTarget(target: TargetSpec): string {
  if (typeof target === 'string') return targetText(target);
  return targetText({ type: 'random', count: 1, filter: target.filter });
}
