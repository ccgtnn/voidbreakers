# Статусы, триггеры и ауры

Статусы: frozen, immune, stealth, poisonous, lifesteal, silenced, bleeding, dormant. Длительности: permanent, thisTurn, nextTurn, {turns}, whileSourceAlive; nextTurn — следующий ход владельца цели. Семантика/истечение — engine.
Триггеры: battlecry/spell/deathrattle, damaged/dealtDamage/beforeAttack/afterAttack, turnStart/turnEnd/afterSpell, cardDrawn/cardPlayed/minionSummoned/minionDied; who — участник, whose — владелец события, targetKind — вид цели; activeIn по умолчанию ['board']. Диспетчеризация — engine.
addTrigger {ability, owner: 'source' | 'player', once}: только регистрация через api.addTrigger(ownerRef, ability, once, source); вложенные эффекты не исполняются и не требуют цели при розыгрыше. Для player ownerRef = сам игрок, регистрация не зависит от жизни источника; engine при once удаляет её после первого подходящего события (turnStart/whose: friendly — следующий свой ход).
Aura.scope: Filter | 'source'; source — только источник, например attack/add/+3/whileDamaged или +2/opponentTurn. resolveAuraTargets выбирает цели без применения ауры; условия, пересчёт и модификаторы остаются в engine.

beforeAttack соответствует attackDeclared: who — атакующий, eventTarget — защитник, whose — атакующий. У оружия who по умолчанию его герой, как у afterAttack. Engine полностью разрешает способности и смерти до вычисления боевого урона; при потере участника атака тратится без урона/afterAttack/расхода прочности. Общий лимит 200 способностей на действие включает beforeAttack.
