# engine

Чистый детерминированный контракт через index.ts: dispatch(state, action, catalog) → { state, events, error? }.
Зависимости только от публичных shared/effects; RNG хранится в MatchState. DOM, Vue, таймеры, Math.random запрещены.
Новый матч: dispatch(createMatchState(), { type: 'startMatch', seed, decks, heroPowers? }, catalog); повторный старт запрещён.
Все прочие действия несут player: 0 | 1; до старта и после завершения запрещены, выборы/сдача разрешены уже при муллигане.
Права проверяются до эффектов; отказ возвращает исходный state, [], error. Внутренние функции мутируют рабочую копию. endTurn — только активному; concede — любому игроку матча, побеждает соперник. main изменяется только через PR.
heroPowers?: [cardId|null, cardId|null] принимает только heroPower каталога; игрок хранит heroPower: {cardId, usedThisTurn}|null и stats.heroPowerCost с базой cost силы.
heroPower {player, target?}: общие проверки хода/маны/выбора цели, наличие/неиспользованность силы; обязательная цель без кандидатов запрещает активацию.
Оплата heroPowerCost (включая tempMana), runEffects для trigger.on spell с source = свой герой и sourceType heroPower, usedThisTurn = true, heroPowerUsed {player, cardId, target?}, затем drain/deaths/ауры; сброс флага в начале своего хода.
Инвариант: createMatchState и любое состояние, возвращённое dispatch (включая startMatch), содержат актуальные ауры; dispatch пересчитывает их в конце каждого действия, legalActions/actionError читают переданное состояние без проекции и клонирования.
Завершённый/не начатый матч, чужой ход/выбор → []; свой discover → choose по индексам, свой mulligan → один replace: [] (оба начальных игрока отвечают в любом порядке).
В свой ход: playCard × цели × позиции 0…board.length для существ, attack × защитники, heroPower × цели, endTurn; concede исключён. Позиции и EntityRef канонические; допустимость каждого кандидата ⇔ dispatch без error.
CardCatalog = ReadonlyMap<string, CardDef> из effects, вне MatchState. createEffectApi мутирует state; вне dispatch его клонирует вызывающий.

## Ожидание выбора
MatchState.pendingChoices — общая очередь FIFO: при ожидании разрешены только выбор головы её игроком и concede; остальные действия отклоняются без изменений.
Исключение — начальные два { kind: 'mulligan', player }: отвечают в любом порядке, каждый один раз; turn = 0 до обоих ответов. startMatch перемешивает колоды и раздаёт 3/4, создаёт mulliganOffered; mulligan { player, replace: instanceId[] } проверяет уникальные id руки.
Заменяемые возвращаются в колоду, затем shuffle/RNG и равный добор (могут вернуться); replace: [] сохраняет порядок/RNG. Событие mulliganDone.
После обоих ответов второй игрок получает coin, затем начинается первый ход. thisTurn tempMana исчезает в конце хода; manaSpent сбрасывается в начале.
discover выбирает до 3 разных id каталога по class/cardType без token через RNG; пустой пул ничего не делает. discoverOffered содержит варианты. Выбор { kind: 'discover', player, options, then, source, sourceType } хранится без API; текущие триггеры/смерти/ауры завершаются до следующего действия.
choose { player, index } берёт голову, создаёт карту руки (переполнение → cardBurned), даёт discoverChosen и исполняет then с eventTarget этой карты. У сгоревшей карты нет цели в руке: адресованные ей эффекты пропускаются, прочие then выполняются; затем обычные drain/deaths/ауры.
Выбор во время конца/начала хода приостанавливает оставшиеся фазы: очистку, смену игрока и доборы. После последнего choose продолжение возобновляется с сохранённой точки, без повторных событий/доборов; завершение муллигана и выдача coin также ждут выборов.
## Сущности и характеристики
CardInstance: instanceId/cardId, ленивые stats из каталога при первом модификаторе; неизвестный id/отсутствующий stat даёт базу 0. MinionState: owner, stats.attack/health/cost, damage, изменяемые keywords/statuses, summonedOnTurn, attacksThisTurn, triggers. Публичный hasProperty(entity, name) из index.ts проверяет keywords ИЛИ statuses: stealth, poisonous, lifesteal, taunt, divineShield, windfury, charge, rush.
health — максимум; текущее здоровье = getStat(health) − damage. WeaponState содержит stats.attack/durability. hero.health в API = hero.maxHealth; прочие характеристики — hero.stats. Атака героя = stats.attack + атака оружия.
Игрок: weapon|null, triggers, counters; tempMana с базой 0, доступная мана = manaCrystals + getStat(tempMana) − manaSpent. *ThisTurn сбрасываются в начале хода владельца, *ThisMatch сохраняются.
Розыгрыш увеличивает cardsPlayed*, spellsCast* для заклинаний, manaSpentThisTurn; смерти — minionsDied*.
getStat: последний set → multiply → add → max (нижние границы) → min (верхние), затем floor и минимум 0. Нижняя граница max ограничена значением после этапа set (без set — базовым), поэтому не может поднять характеристику выше этого baseline. Внутри группы сохраняется порядок массива. Обычные Modifier.id из nextModifierId, aura: true имеет стабильный ID.

## Выбор целей и операции
query применяет AND относительно context.player; character = hero/minion, card = hand/deck/graveyard. Без zone выбирается board (hero/player/minion/weapon); off-board карты требуют zone. Соседи — индексы ±1 board; позиция центра сохраняется даже при летальном уроне/destroyed до физического удаления в deaths.
keyword берётся из keywords существа, иначе каталога; у персонажей keyword/status учитывают hasProperty; damaged — только hero/minion.
attackAtLeast учитывает модификаторы; чтение ленивых статов не мутирует state. not обрабатывает effects.
Удалённые/destroyed/существа с health ≤ 0 не выбираются и не изменяются по EntityRef; погибшие занимают слот до deaths.
source — атрибуция, может отсутствовать. deferWinner позволяет лечить героя с отложенным летальным уроном до deaths.
damage игнорирует immune, иначе снимает divineShield (shieldPopped) или даёт minionDamaged/heroDamaged с source. damageHero сам проверяет immune (включая усталость: fatigue растёт, урон/heroDamaged отсутствуют), затем тратит броню перед здоровьем; весь урон герою, включая усталость, идёт через него. По умолчанию проверяет победу сразу.
При бое, эффектах и обычном доборе проверка отложена до deaths; heal/armorGained/armorLost сообщают фактическое количество.
destroy помечает существ destroyed; оружие сразу удаляет общим destroyWeapon и переносит в graveyard (также при замене).
summon добавляет справа только minion из каталога; неизвестный id/занятые boardSlots ничего не делают.
createCard кладёт в конец; top/bottom/random задают позицию, random использует RNG. Переполнение руки → graveyard/cardBurned. Успешные create/draw дают cardCreated/cardDrawn; карты в событиях — независимые снимки. Добор прекращается после конца матча.
spellDamage = stat игрока + keyword spellDamage живых своих существ: строка +1, объект +amount.

## Ауры и длительности
refreshAuras вычисляет новые aura-модификаторы по instanceId источников и порядку каталога до снятия старых, затем атомарно заменяет их во всех зонах: временное обнуление здоровья не исключает живых существ/героев из целей и источников.
Источники — живые несилённые существа board и действующее оружие; scope Filter/'source' разрешает resolveAuraTargets из effects.
value считает evaluateValue; stat/op берутся из ауры. Статы карт создаются лениво; несколько источников складываются без накопления.
whileDamaged требует damage > 0 источника, opponentTurn — ход противника. Проход однократный, без поиска неподвижной точки.
legalActions фильтрует кандидатов общим с dispatch actionError; пересчёт аур — после move перед resolve, на входе/выходе drain, после каждой способности и в конце dispatch.
После удаления источников очищается whileSourceAlive; снятие бонусов здоровья проходит через очередную волну смертей.
Срок модификаторов/статусов фиксируется при наложении (expiresOnTurn); владелец цели, а не источника, определяет окончания ходов.
thisTurn снимается в конце текущего хода у обеих сторон; nextTurn — в конце следующего хода владельца цели (текущий не считается).
{ turns: N } — после N окончаний ходов владельца цели, включая текущий его ход, если наложено в нём; чужие окончания не считаются.
whileSourceAlive снимается после ухода источника с board, немота его не снимает; permanent не истекает.
Проверяются статы hero/player/minion/weapon и карт hand/deck/graveyard, статусы hero/minion; перемещение карты не продлевает срок.
addStatus сохраняет appliedOnTurn; removeStatus удаляет статусы; hasStatus проверяет hasProperty. frozen исключена из всех общих правил истечения.
frozen запрещает атаку и снимается в конце хода владельца при appliedOnTurn < state.turn независимо от duration. Повторное наложение продлевает заморозку; полное снятие создаёт unfrozen { target }.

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

## Триггеры
Источники: способности существ/оружия board (activeIn по умолчанию ['board']), карты hand/deck при явном activeIn, addTrigger сущности/игрока.
spell/battlecry запускает только розыгрыш, deathrattle — только deaths; silenced отключает способности существа, включая хрипы.
Летальный удар ещё вызывает триггеры до удаления существа; удалённый источник не слушает minionDied.
Один dispatch: FIFO новых событий, способности события по instanceId владельца, при равенстве каталог перед регистрациями в порядке добавления. Новые события эффектов идут в хвост; drain читает только новые. Общий лимит 200 (включая хрипы) на всё действие и обе границы хода.
201-я попытка даёт одно triggerLimitReached и не исполняется; оставшиеся способности пропускаются, погибшие удаляются.
addTrigger хранит копии ability/once/исходного source и sourceType его карты при регистрации; у player/hero получает ID из nextInstanceId.
Сопоставление/порядок/player относятся к владельцу; исполнение регистрации использует исходные source/sourceType, даже после его смерти.
Для источника без карты тип определяется kind minion/weapon, иначе 'spell'. once удаляется после первого исполнения.
Обычный EffectContext: player/source владельца, sourceType его карты, eventTarget из таблицы. who по умолчанию source, у оружия — его герой. who friendly/enemy/any проверяет субъект; whose — сторону относительно владельца (без поля любую). Без субъекта who не применяется. cardPlayed/minionSummoned с who friendly/any исключают само существо-источник; who source сохраняет самосрабатывание.
targetKind требует eventTarget, character = hero/minion; cardPlayed сохраняет identity source по instanceId при переходе на board.
Усталость не имеет source и не вызывает dealtDamage; heroDamaged содержит source только при атрибутированном уроне.

| trigger.on | Событие | Субъект (who) | eventTarget (targetKind) | Сторона (whose) |
| --- | --- | --- | --- | --- |
| damaged | minionDamaged / heroDamaged | Получивший урон | Он же | Получивший урон |
| dealtDamage | minionDamaged / heroDamaged | Источник урона | Получивший урон | Источник урона |
| afterAttack | attackCompleted | Атакующий | Защитник | Атакующий |
| afterSpell | spellResolved | — | — | Заклинатель |
| turnStart | turnStarted | — | — | Активный игрок |
| turnEnd | turnEnded | — | — | Активный игрок |
| cardDrawn | cardDrawn | Карта | Она же | Владелец карты |
| cardPlayed | cardPlayed | Карта | Она же | Владелец карты |
| minionSummoned | minionSummoned | Существо | Оно же | Владелец существа |
| minionDied | minionDied | Существо | Оно же | Владелец существа |
