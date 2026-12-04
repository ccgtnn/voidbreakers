# Сущности, характеристики и модификаторы

## Сущности и характеристики
CardInstance: instanceId/cardId, ленивые stats из каталога при первом модификаторе; неизвестный id/отсутствующий stat даёт базу 0. MinionState: owner, stats.attack/health/cost, damage, изменяемые keywords/statuses, summonedOnTurn, attacksThisTurn, triggers. Публичный hasProperty(entity, name) из index.ts проверяет keywords ИЛИ statuses: stealth, poisonous, lifesteal, taunt, divineShield, windfury, charge, rush.
health — максимум; текущее здоровье = getStat(health) − damage. addModifier с health/set сбрасывает damage существа до 0. У героя damage сохраняется. WeaponState содержит stats.attack/durability. hero.health в API = hero.maxHealth; прочие характеристики — hero.stats. Атака героя = stats.attack + атака оружия.
Игрок: weapon|null, triggers, counters; tempMana с базой 0, доступная мана = max(0, manaCrystals + getStat(tempMana) − manaSpent − (manaLocked ?? 0)). *ThisTurn сбрасываются в начале хода владельца, *ThisMatch сохраняются.
Розыгрыш увеличивает cardsPlayed*, spellsCast* для заклинаний, manaSpentThisTurn; смерти — minionsDied*.
getStat пропускает обычные модификаторы, стоящие в массиве до последнего обычного set. Ауры действуют независимо от позиции; если есть set от ауры, последний такой set задаёт значение для следующих операций. Затем применяются multiply → add → max (нижние границы) → min (верхние), floor и минимум 0. Нижняя граница max ограничена значением после этапа set (без set — базовым). Внутри каждой группы сохраняется порядок массива. Когда временный set истекает, прежние модификаторы снова учитываются. Обычные Modifier.id из nextModifierId, aura: true имеет стабильный ID.

MinionState.grantedKeywords?: GrantedKeyword[] — выдача addKeyword со сроком; auraKeywords?: AuraKeyword[] — пересобираемые ауры со стабильным id и флагом расхода. hasProperty учитывает оба списка наряду с keywords/statuses; расход удаляет все обычные представления и помечает ауровые consumed. Это общий путь для Провокации, Рывка, Натиска, щита и прочих уже поддерживаемых правил ключевых слов.
cloneState (clone.ts) рекурсивно копирует весь граф, включая оба новых списка, записи, source и объект duration; копия не разделяет изменяемые данные с исходником. Отдельный тест проверяет эти поля. Новые поля ленивые, поэтому состояния существующих карт и три контрольных хеша не меняются.

Перегрузка хранится в необязательных PlayerState.overloadPending и PlayerState.manaLocked; отсутствие поля означает 0. cloneState копирует оба числа общим обходом. Состояния партий без перегрузки сохраняют прежнюю форму JSON.

`EffectApi.readStat` читает живую цель через `resolveEntity` и `readEntityStat` с учётом модификаторов. Для недоступной цели возвращается 0. Сохранением атаки перед уничтожением управляет исполнитель списка эффектов.

Режим `readStat(target, 'health', 'current')` подключён в kernel/index.ts:
для живых hero/minion использует getHeroHealth/getMinionHealth.
Два аргумента читают максимум здоровья; current — максимум минус damage.
Другие характеристики и виды сущностей сохраняют обычное чтение readEntityStat.
Общий resolveEntity по-прежнему исключает недоступные/мёртвые цели: результат 0,
в том числе для героя с отложенным летальным уроном; исключения heal сюда не перенесены.
targetStat/health вычисляется при каждом эффекте; health/add/permanent оставляет damage:
3 из 5 → 6 из 8 → 12 из 14. Это усиление без healed и реакций лечения.
Актуальные модификаторы/ауры учитываются общими функциями; снятие ауры и немота
сохраняют существующие правила. Новых полей и изменений addModifier/multiply/heal нет.
Контракт effects подключён; настоящая карта жреца пока не добавлена.

`gainManaCrystal {count: 1, full: false}` увеличивает manaCrystals и manaSpent на 1: доступная мана текущего хода сохраняется, даже при tempMana и manaLocked. Это техническое смещение, поэтому counters.manaSpentThisTurn не растёт. На следующем своём beginSetup manaSpent сбрасывается: кристалл наполняется вместе с остальными, затем действует Перегрузка. Новых полей нет; cloneState уже копирует оба числа. Лимит читается через getStat(stats.maxMana), стандарт — 10. При уже достигнутом лимите вместо роста — один drawCards с обычными сгоранием/усталостью. Неподдерживаемые count/full в API пропускаются.
