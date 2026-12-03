# Цели и фильтры

Цели: source, герои/игроки сторон, eventTarget, chosen, all, random (без повторов), chosenAndAdjacent. Нет целей — пропуск; split заново выбирает цель каждого 1 урона; spellDamage прибавляется к общему урону один раз.
query исполняет AND фильтров относительно context.player; character = minion/hero; minion/hero/weapon — живые сущности стола, card — экземпляры карт. adjacentTo возвращает соседей по столу, без самой цели; порядок задаёт engine. not?: Filter исключает совпадения со всем вложенным фильтром; рекурсивное отрицание разрешается effects для целей, count, условий и аур.
Выбор при розыгрыше: requiresTarget/validTargets смотрят battlecry/spell; все chosen-фильтры, включая ветви if, пересекаются. Отложенные эффекты discover не участвуют; выбранная цель перепроверяется при исполнении.
Ручной выбор (`chosen`, `chosenAndAdjacent`) разрешён только в `battlecry` и `spell` (заклинание или сила героя); в остальных триггерах и `discover.then` используйте случайную цель, `eventTarget` или фильтр — `validateCard` отклоняет такие карты.

Tribe = beast | mech; CardDef.tribes?: Tribe[] задаёт расы существа в каталоге. validateCard отклоняет tribes у остальных типов (включая пустой массив). Filter.tribe входит в AND и требует minion в определении карты с указанной расой; поддерживает not, count, countAtLeast, цели и scope ауры. Немота расу не меняет. tribeLabel экспортирован: «Зверь» / «Механизм»; строку расы на карте рисует UI.
