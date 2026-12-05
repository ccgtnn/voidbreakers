# Статусы, триггеры и ауры

Статусы: frozen, immune, stealth, poisonous, lifesteal, silenced, bleeding, dormant. Длительности: permanent, thisTurn, nextTurn, {turns}, whileSourceAlive; nextTurn — следующий ход владельца цели. Семантика/истечение — engine.
Триггеры: battlecry/spell/deathrattle, damaged/healed/dealtDamage/beforeAttack/afterAttack, turnStart/turnEnd/afterSpell, cardDrawn/cardPlayed/minionSummoned/minionDied; who — участник, whose — владелец события, targetKind — вид цели; activeIn по умолчанию ['board']. Диспетчеризация — engine.
addTrigger {ability, owner: 'source' | 'player', once}: только регистрация через api.addTrigger(ownerRef, ability, once, source); вложенные эффекты не исполняются и не требуют цели при розыгрыше. Для player ownerRef = сам игрок, регистрация не зависит от жизни источника; engine при once удаляет её после первого подходящего события (turnStart/whose: friendly — следующий свой ход).
Aura.scope: Filter | 'source'; source — только источник, например attack/add/+3/whileDamaged или +2/opponentTurn. resolveAuraTargets выбирает цели без применения ауры; условия, пересчёт и модификаторы остаются в engine.

beforeAttack соответствует attackDeclared: who — атакующий, eventTarget — защитник, whose — атакующий. У оружия who по умолчанию его герой, как у afterAttack. Engine полностью разрешает способности и смерти до вычисления боевого урона; при потере участника атака тратится без урона/afterAttack/расхода прочности. Общий лимит 200 способностей на действие включает beforeAttack. validateCard запрещает discover в beforeAttack/afterAttack, в том числе в ветвях if: ожидающий выбор не может прервать атаку. Вложенный addTrigger проверяется по собственному событию.

Trigger.tribe?: Tribe ограничивает субъект события по определению карты (не eventTarget). Совмещается с who/whose/targetKind; minionDied использует cardId события после удаления существа. «Падальщик»: on: minionDied, who: friendly, whose: friendly, tribe: beast; погибший источник уже отсутствует среди активных источников.
Aura — union: {stat, op, value, scope, condition?} | {keyword, scope, condition?} | {status: 'immune', scope, condition?}; варианты не смешивают stat/op/value, keyword и status. resolveAuraTargets одинаков для обоих вариантов, исполнение — engine.

Aura.scope {adjacentToSource: true} выбирает соседей существа-источника через общий фильтр. Состав соседей определяется позицией при каждом пересчёте в engine.

Аура «Ваш герой обладает Неуязвимостью»: `{status: 'immune', scope: {kind: 'hero', side: 'friendly'}}`. Это минимальный статусный вариант Aura: другие StatusName пока не поддерживаются; цели — герои/существа (включая source), условия общие. validateCard отвергает другие статусы, смешение вариантов и явно не-персонажные цели. Срок действия задаёт активность источника в engine, а не duration.

## healed — реакция на фактическое лечение

Событие подключено к общей FIFO engine; [порядок реакций](../../engine/docs/triggers.md).
Карта priest-03 «Послушница Маяка» использует эту способность.
Субъект события и eventTarget — исцелённый персонаж, а не источник лечения.
who относится к исцелённому персонажу, whose — к его владельцу.
Событие соответствует фактическому восстановлению здоровья > 0.
Одна реакция на одно исцеление персонажа, не на каждую единицу здоровья.
Лечение полностью здорового персонажа не создаёт реакцию.
targetKind: minion исключает героев; who: any включает самого носителя.
activeIn ограничивает зону носителя способности, по умолчанию ['board'].
Форма способности Послушницы (1 мана, существо 1/3):
`{trigger: {on: 'healed', who: 'any', targetKind: 'minion'}, effects: [{type: 'draw', count: 1}]}`.
Общие ограничения validateCard сохраняются: eventTarget допустим,
выбранная игроком цель недоступна, включая вложенные эффекты и addTrigger.
