# effects
Карта — данные; новая механика = новый член Effect/StatusName/TriggerEvent/Value/Condition/StatName/KeywordName/CardType/Zone, без переделки существующих. Условий по id нет.
Зависимости: только публичный shared; engine, content и UI запрещены. Весь публичный API — index.ts.
Кирпичики: damage/heal, gainArmor/loseArmor, draw, destroy, modifyStat, addStatus/removeStatus, summon, createCard, destroyWeapon, if, addTrigger, discover.
Цели: source, герои/игроки сторон, eventTarget, chosen, all, random (без повторов), chosenAndAdjacent. Нет целей — пропуск; split заново выбирает цель каждого 1 урона; spellDamage прибавляется к общему урону один раз.
query исполняет AND фильтров относительно context.player; character = minion/hero; minion/hero/weapon — живые сущности стола, card — экземпляры карт. adjacentTo возвращает соседей по столу, без самой цели; порядок задаёт engine. not?: Filter исключает совпадения со всем вложенным фильтром; рекурсивное отрицание разрешается effects для целей, count, условий и аур.
Выбор при розыгрыше: requiresTarget/validTargets смотрят battlecry/spell; все chosen-фильтры, включая ветви if, пересекаются. Отложенные эффекты discover не участвуют; выбранная цель перепроверяется при исполнении.
Value: число, armor (multiplier → округление вниз → max), count (число уникальных целей × multiplier, затем max; multiplier по умолчанию 1, без округления), counter (имя определяет счётчик матча/хода). Значения вычисляются перед каждым кирпичиком; if проверяет chosenTarget → eventTarget → source; counterAtLeast — свой счётчик.
Статусы: frozen, immune, stealth, poisonous, lifesteal, silenced, bleeding, dormant. Длительности: permanent, thisTurn, nextTurn, {turns}, whileSourceAlive; nextTurn — следующий ход владельца цели. Семантика/истечение — engine.
Триггеры: battlecry/spell/deathrattle, damaged/dealtDamage/afterAttack, turnStart/turnEnd/afterSpell, cardDrawn/cardPlayed/minionSummoned/minionDied; who — участник, whose — владелец события, targetKind — вид цели; activeIn по умолчанию ['board']. Диспетчеризация — engine.
addTrigger {ability, owner: 'source' | 'player', once}: только регистрация через api.addTrigger(ownerRef, ability, once, source); вложенные эффекты не исполняются и не требуют цели при розыгрыше. Для player ownerRef = сам игрок, регистрация не зависит от жизни источника; engine при once удаляет её после первого подходящего события (turnStart/whose: friendly — следующий свой ход).
Aura.scope: Filter | 'source'; source — только источник, например attack/add/+3/whileDamaged или +2/opponentTurn. resolveAuraTargets выбирает цели без применения ауры; условия, пересчёт и модификаторы остаются в engine.
EffectApi — синхронный контракт без состояния effects; все изменения/ограничения/модификаторы/ауры выполняет engine. add/set/multiply/min/max — арифметика со значением; max задаёт нижнюю границу. Ауры применяются по порядку данных.
createCard.pool — явный массив id, выбор через api.random(); пустой пул пропускается. discover.pool — фильтр class/cardType выбора. Пулы и CardDef поставляет content; карта здесь не создаётся.
Метод EffectApi.discover необязателен; без него исполнитель бросает UnsupportedEffectError. При наличии discover вызывает api.discover(context.player, pool, then ?? [], context); engine выбирает варианты, ждёт игрока и исполняет then с выбранной картой в eventTarget.
discover обязан быть последним эффектом в своём списке; validateCard(card) → string[] проверяет все abilities, ветви if/else, discover.then и addTrigger рекурсивно. Функция экспортирована через index.ts; выполнение выбора/пауза — engine.
tempMana — мана сверх кристаллов; Монета: modifyStat friendlyPlayer/tempMana/add/1/thisTurn → «Получите 1 кристалл маны до конца хода». Расход/учёт — engine.
Текст: describeCard(card, lookup?) возвращает предложения на русском; lookup(id) → CardDef | undefined нужен для имён создаваемых карт и имён/характеристик/ключевых слов призываемых существ. Без lookup или при отсутствии карты используется id. Пустые abilities/effects не дают текста.
Порядок текста: keywords → auras → abilities; внутри каждой части сохраняется порядок данных. Шаблоны зависят только от структуры, типа источника, фильтров и операций, никогда от id/имени карты.
Числительные: N ед. урона / N ед. здоровья / N ед. брони; 1 карту / 2–4 карты / 5+ карт; 1 существо / 2–4 существа / 5+ существ; 11–14 — множественное число; временная мана — 1 кристалл / 2–4 кристалла / 5+ кристаллов маны; длительность — на 1 ход / 2–4 хода / 5+ ходов. draw 1 — «Возьмите карту», summon 1 — «Призовите существо».
Цели согласуются с действием: урон — дательный, уничтожение/заморозка — винительный, усиление выбранной цели — «Дайте» + дательный, случайной/всех — именительный. side/status/damaged/excludeSource/keyword/attackAtLeast/hand выводятся словами; простое not frozen — «незамороженные», сложные отрицания сохраняются явно.
damage + frozen одной неслучайной цели объединяются в обоих порядках с сохранением порядка данных; для all — «нанесите … всем … и заморозьте их». split — «N ед. урона, распределённые случайным образом между целями»; при amount 1 — случайной цели без распределения. armor — «урон, равный вашей броне»; count — «N … за каждое …», затем ограничение max.
Два соседних modifyStat attack/health с op add, одинаковыми значениями, целью и длительностью объединяются в +A/+H. Случайные цели не объединяются. permanent без суффикса; thisTurn — «до конца хода».
Триггеры battlecry/deathrattle — префикс с двоеточием; spell без префикса; события — естественные обороты. У оружия afterAttack относится к герою. Нестандартные ограничения who/whose/targetKind/activeIn сохраняются явно.
Одноразовый addTrigger владельцу player на свой turnStart/turnEnd — «В начале/конце вашего следующего хода …»; остальные регистрации явно называют владельца и повторяемость. discover.then использует те же шаблоны и lookup рекурсивно.
Ауры source: «Пока это существо ранено, оно получает …», «Во время хода противника получает …». Отрицательная стоимость + следующий max с теми же scope/condition — «стоят на N меньше (но не меньше M)». У заклинаний в руке зона подразумевается только в этой формулировке.
Покрытие: «новый» означает добавление члена типа и соответствующего API/обработчика, а не готовое исполнение; keyword/status/trigger/aura требуют семантики engine. Таблица — план расширений, не список реализованных правил.
| Механика | Выражение / необходимое расширение |
| --- | --- |
| Боевой клич | Триггер battlecry + кирпичики |
| Предсмертный хрип | Триггер deathrattle + кирпичики |
| Провокация | Keyword taunt; легальность атак — engine |
| Божественный щит | Keyword divineShield; поглощение — engine |
| Маскировка | Статус stealth; выбор целей — engine |
| Рывок | Keyword charge; разрешение атаки — engine |
| Натиск | Keyword rush; ограничение атаки героя — engine |
| Неистовство ветра | Keyword windfury; число атак — engine |
| Похищение жизни | Статус/keyword lifesteal; лечение от фактического урона — engine |
| Яд | Статус/keyword poisonous; уничтожение после урона — engine |
| Урон от заклинаний | Stat spellDamage / keyword spellDamage; прибавка — исполнитель |
| Немота | addStatus silenced; снятие способностей/аур — engine |
| Заморозка | addStatus frozen; запрет атак и снятие — engine |
| Неуязвимость | addStatus immune; предотвращение — engine |
| Секрет | Новые Zone secret, TriggerEvent до действия, Effect отмены; engine |
| Раскопка | discover → api.discover; варианты, ожидание выбора и исполнение then — engine |
| Сверхурон | Новый Condition overkill + данные фактического урона от engine |
| Бешенство | Новый TriggerEvent frenzy (однократно, выжил после урона); engine |
| Резонанс | Новый TriggerEvent spellburst (одно заклинание); engine |
| Броня | gainArmor/loseArmor; Value armor |
| Оружие | CardType weapon, attack/durability, destroyWeapon; экипировка — engine |
| Сила героя | CardType/sourceType heroPower, trigger { on: 'spell' }; requiresTarget/validTargets и текст как у заклинания, без бонуса spellDamage; Stat heroPowerCost, активация — engine |
| Монета | modifyStat friendlyPlayer/tempMana/add/1/thisTurn |
| Временная мана | StatName tempMana + modifyStat thisTurn; ресурс/границы — engine |
| Усталость | Операция engine при draw из пустой колоды; растущий счётчик |
| Сгорание | Операция engine при draw/createCard сверх handLimit |
| Токены | token: true + summon/createCard |
| Перерождение | Keyword reborn; возврат копии с 1 здоровьем однократно — engine |
| Неуловимость | Keyword elusive; фильтрация заклинаний/силы героя — engine |
| Противодействие | Новый Effect counterAction и операция отмены engine |
| Обмен | Новый Effect trade и операция обмена engine |
| Спячка | addStatus dormant; длительность/пробуждение — engine |
| Временная карта | Новый Effect expireCard (перемещение/удаление по сроку); engine |
| Срабатывает при взятии | cardDrawn + who: source, activeIn: ['deck']; событие до перемещения — engine |
| Серия приёмов | if + counterAtLeast карт, сыгранных ранее в этом ходу |
| Выберите эффект | Новый Effect choose с ветвями; выбор/продолжение — engine |
| Изгой | Новый Condition handEdge; позиции руки — engine |
| Финал | Новый Condition manaEmpty; остаток маны после оплаты — engine |
| Жажда маны | Новый Condition maxManaAtLeast; доступ к характеристике — engine |
| Насыщение | minionDied + activeIn: ['hand']; новый Value sourceCounter и Effect transformCard |
| Порча | cardPlayed + activeIn: ['hand']; новые Condition higherCost и Effect transformCard |
| Навскидку | Новый Condition enteredHandThisTurn; история перемещений — engine |
| Перегрузка | Новый StatName lockedMana + modifyStat nextTurn; блокировка — engine |
| Задания | Новая Zone quest; триггеры/счётчики + новый Effect completeQuest |
| Карты героя | Новый CardType hero + Effect replaceHero; операция engine |
| Локации | Новый CardType location; активация, прочность и перезарядка — engine |
| Эхо | Новый Effect copyCard + expireCard; копия до конца хода — engine |
| Дуплет | Новый Effect copyCard с удалением свойства у копии; engine |
| Магнетизм | Новый Effect mergeMinions; объединение характеристик/способностей — engine |
| Вербовка | Новый Effect recruit; перенос из колоды на стол — engine |
| Адаптация | Новый Effect adapt (выбор случайных улучшений); engine |
| Ковка | Новый Effect forge/transformCard; действие в руке и оплата — engine |
| Улов | Новый Effect dredge; просмотр нижних карт и перестановка — engine |
| Титан | Новый Keyword titan и Effect activateAbility; выбор/учёт использованных — engine |
| Перемотка | Новый Effect rewind; история заклинаний и выбор копии — engine |
| Сверхисцеление | Новый TriggerEvent overheal с величиной избыточного лечения; engine |
| Сброс | Новый Effect discard; перемещение из руки в кладбище — engine |
| Кровотечение | Статус bleeding + turnStart/if/damage; для изменяемой силы — новые StatName и Value stat |
| Лимит хода | modifyStat friendlyPlayer/enemyPlayer: turnTime; таймер — engine |
| Замена героя | Новый Effect replaceHero; операция engine |
