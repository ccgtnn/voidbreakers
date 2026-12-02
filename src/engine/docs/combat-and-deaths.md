# Розыгрыш, бой и смерти

## Порядок действий
playCard { player, instanceId, target?, position? }: известная карта руки, стоимость из stats.cost, позиция 0…board.length (справа по умолчанию).
Стадии: validate → announce → pay → move → resolve → aftermath; перехваты добавляются перед pay. Ошибка стадии откатывает всё действие.
validate не мутирует state; выбранная цель входит в validTargets без вражеских stealth; zone по умолчанию board.
При обязательной цели без кандидатов spell запрещено, battlecry идёт без chosenTarget; эффекты с выбранной целью пропускаются.
Существо/оружие сохраняет instanceId/stats карты; source клича — board. Source spell — карта из руки для атрибуции после move.
resolve выполняет spell/battlecry через runEffects; после эффектов spell даёт spellResolved и уходит в graveyard, затем drain/deaths.
attack { player, attacker, defender }: своё живое существо/герой против вражеского живого существа/героя board; проверки до изменений.
frozen/dormant запрещают атаку; stealth запрещает выбор защитника и снимается с атакующего. Видимые живые taunt обязательны.
Существо атакует один раз (windfury — два), герой — один; в ход появления charge разрешает любые цели, rush — только существ.
После attackDeclared фиксируется урон обеих сторон; ответный урон только у существа. immune/щит дают 0 нанесённого урона.
При любом положительном уроне от существа poisonous помечает цель-существо destroyed; lifesteal лечит героя на нанесённый урон (броня/избыток включены).
Оба боевых урона наносятся до лечения lifesteal, включая атаку героя.
Герой использует keywords только действующего оружия (не destroyed, durability > 0) из каталога; сила героя их не получает и не запускает dealtDamage оружия (sourceType heroPower сохраняется в событиях урона); прочность расходуется permanent add −1. Затем attacksThisTurn++, attackCompleted, drain/deaths.
Оружие на последней прочности успевает выполнить afterAttack. turnEnd: событие → drain/deaths → thaw/истечение → deaths → смена игрока.
Начало хода: пересчёт аур → сброс счётчиков/атак и начисление маны → turnStart/drain/deaths → каждый обычный добор с drain/deaths.
Волна deaths удаляет всех погибших/destroyed по instanceId обоих игроков, переносит карты в graveyard, затем удаляет исчерпанное оружие.
После удаления всей волны существ и сломанного оружия один refreshAuras снимает их ауры/whileSourceAlive до первого хрипа. Затем исполняются её deathrattle по instanceId, затем drain и новые волны до стабилизации; лишь затем проверяется победа.
