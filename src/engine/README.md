# engine

Чистые детерминированные функции состояния, действий и очереди событий.
Публичный контракт — dispatch(state, action, catalog) → { state, events } через index.ts.
Разрешены зависимости только от публичных API shared и effects.
Случайность поступает только через RNG из состояния матча, реализованный в shared.
Запрещены DOM, Vue, таймеры и Math.random.
Для нового матча вызвать dispatch(createMatchState(), { type: 'startMatch', seed, decks }, catalog).

Каждое действие, кроме startMatch, несёт player: PlayerId (0 | 1).
Это обязательное правило и для всех новых действий: dispatch проверяет право
игрока на действие до любых изменений состояния и создания событий.
endTurn разрешён только активному игроку; отказ возвращает исходное состояние,
пустой список событий и error. concede разрешён любому игроку во время матча:
побеждает соперник сдавшегося. До старта и после завершения эти действия запрещены.

Внутренние функции изменяют только рабочую копию состояния, созданную dispatch.
damage.ts: damageHero(state, player, amount, events) сначала расходует броню,
затем увеличивает damage героя, создаёт heroDamaged и проверяет конец матча.
Усталость, а в будущем все атаки и заклинания, наносят урон герою только через
эту функцию. rules.ts содержит checkWinner; draw.ts отвечает только за добор.

CardCatalog = ReadonlyMap<string, CardDef> из публичного effects; в MatchState каталога нет.
Текущим startMatch/endTurn/concede определения не нужны; параметр dispatch подготовлен для розыгрыша.
createEffectApi(state, catalog, events) изменяет переданную рабочую копию; вне dispatch её явно клонирует вызывающий код.
Новых действий нет; вызов эффектов при розыгрыше подключается следующей задачей.

CardInstance содержит instanceId/cardId и ленивые stats: первый модификатор создаёт Stat из базы каталога.
Неизвестные id допустимы в экземплярах (включая coin); отсутствующая базовая характеристика равна 0.
MinionState хранит owner, stats.attack/health/cost, damage, изменяемую копию keywords, statuses,
summonedOnTurn, attacksThisTurn и triggers. stats.health — максимум; текущее здоровье = getStat(health) − damage.
WeaponState хранит attack/durability; hero.health в API обращается к прежнему hero.maxHealth, прочие статы — hero.stats.
Игрок хранит weapon|null, triggers, counters; ключи *ThisTurn сбрасываются в начале каждого хода у обоих игроков,
ключи *ThisMatch сохраняются. Наполнение счётчиков розыгрышем — позже.

Modifier использует StatOp, Duration и EntityRef из effects; id выдаёт отдельный nextModifierId.
getStat: последний set → все multiply → все add → все max (нижние границы) → все min (верхние).
В конце округление вниз и ограничение снизу 0; порядок внутри каждой группы соответствует массиву.
В конце хода thisTurn удаляется из всех статов (включая карты/оружие) и статусов героев/существ.
permanent, nextTurn, {turns}, whileSourceAlive хранятся без истечения до задачи триггеров.

query применяет AND полей относительно context.player; character = hero/minion; card охватывает hand/deck/graveyard.
Существа существуют только на board; zone без указания не ограничивает остальные виды. Соседи — индексы ±1 массива board.
keyword берётся из изменяемого списка существа, для карт/оружия — из каталога; status/damaged — только у героев/существ.
attackAtLeast учитывает модификаторы; чтение ленивых статов не изменяет состояние. not разбирает effects, не kernel.
Удалённые, destroyed и существа с health ≤ 0 не выбираются и не изменяются операциями по EntityRef.
Гибель существа только отмечается здоровьем; destroy выставляет destroyed, оружие удаляет сразу.
Погибшие/помеченные занимают слот до будущей обработки смертей. source в операции — атрибуция, он может уже отсутствовать.

damage снимает divineShield с shieldPopped либо создаёт minionDamaged; герой получает урон через damageHero.
heal создаёт healed только с фактически восстановленным количеством; armorGained/armorLost также содержат фактическое.
summon берёт только minion из каталога и добавляет справа; при boardSlots/неизвестном id — ничего.
createCard создаёт экземпляр; по умолчанию кладёт в конец, top/bottom/random задают позицию, random использует RNG матча.
Переполненная рука переносит карту в graveyard с cardBurned; успешное создание даёт cardCreated, draw — cardDrawn.
Карты в событиях — независимые снимки. draw использует прежнюю усталость и прекращается после конца матча.
spellDamage = сумма keyword spellDamage (строка даёт +1, объект — amount) живых своих существ + stat игрока.
addStatus/removeStatus/hasStatus пока только хранят статусы; их игровая семантика кроме щита — позже.
addTrigger сохраняет копию ability/once/source у владельца без исполнения; для карт/оружия triggers создаётся лениво.
Триггеры, ауры, бой, удаление погибших и предсмертные хрипы — отдельные задачи.
