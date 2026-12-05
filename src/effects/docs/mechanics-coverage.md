# Покрытие механик и план расширений

Покрытие: «новый» означает добавление члена типа и соответствующего API/обработчика, а не готовое исполнение; keyword/status/trigger/aura требуют семантики engine. Таблица — план расширений, не список реализованных правил.
| Механика | Выражение / необходимое расширение |
| --- | --- |
| Расы существ | CardDef.tribes beast/mech; Filter.tribe; Trigger.tribe для субъекта, включая minionDied |
| У вас есть… | Condition countAtLeast {filter, value}; одна ветвь if/else |
| Выдача ключевого слова | addKeyword {target, keyword, duration}; сроки/немота/расход — engine |
| Аура ключевого слова | Aura {keyword, scope, condition?}; refreshAuras/hasProperty — engine |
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
| Неуязвимость | addStatus immune; Aura {status: 'immune', scope, condition?}; предотвращение, включая усталость — engine |
| Секрет | CardDef.secret: Ability, Zone secret, maxSecrets, secretRevealed; установка и реакция реализованы в engine; отмена/перенаправление действий — отдельные будущие эффекты |
| Раскопка | discover → api.discover; варианты, ожидание выбора и исполнение then — engine |
| Сверхурон | Новый Condition overkill + данные фактического урона от engine |
| Бешенство | Новый TriggerEvent frenzy (однократно, выжил после урона); engine |
| Резонанс | Новый TriggerEvent spellburst (одно заклинание); engine |
| Броня | gainArmor/loseArmor; Value armor |
| Оружие | CardType weapon, attack/durability, equipWeapon/destroyWeapon; beforeAttack/afterAttack героя; экипировка и хрипы замены — engine |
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
| Перегрузка | CardDef.overload; сумма и блокировка маны на следующий ход — engine |
| Превращение | transform {target, cardId}; замена существа на той же позиции — engine |
| Случайный призыв из набора | summon {pool, count?, distinct?}; RNG и проверка стола — engine |
| Аура соседям источника | Aura.scope {adjacentToSource: true}; позиции на столе — engine |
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
| Сброс | Effect discard → api.discardRandom; перенос из руки в кладбище и cardDiscarded — engine |
| Кровотечение | Статус bleeding + turnStart/if/damage; для изменяемой силы — новые StatName и Value stat |
| Лимит хода | modifyStat friendlyPlayer/enemyPlayer: turnTime; характеристика — engine, часы и timeout-действия — UI |
| Замена героя | Новый Effect replaceHero; операция engine |
