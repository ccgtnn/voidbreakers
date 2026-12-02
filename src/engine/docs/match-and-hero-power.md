# Матч и сила героя

Чистый детерминированный контракт через index.ts: dispatch(state, action, catalog) → { state, events, error? }.
Зависимости только от публичных shared/effects; RNG хранится в MatchState. DOM, Vue, таймеры, Math.random запрещены.
Новый матч: dispatch(createMatchState(), { type: 'startMatch', seed, decks, heroPowers? }, catalog); повторный старт запрещён.
Все прочие действия несут player: 0 | 1; до старта и после завершения запрещены, выборы/сдача разрешены уже при муллигане.
Права проверяются до эффектов; отказ возвращает исходный state, [], error. Внутренние функции мутируют рабочую копию. endTurn — только активному; concede — любому игроку матча, побеждает соперник. main изменяется только через PR.
heroPowers?: [cardId|null, cardId|null] принимает только heroPower каталога; игрок хранит heroPower: {cardId, usedThisTurn}|null и stats.heroPowerCost с базой cost силы.
heroPower {player, target?}: общие проверки хода/маны/выбора цели, наличие/неиспользованность силы; обязательная цель без кандидатов запрещает активацию.
Оплата heroPowerCost (включая tempMana), runEffects для trigger.on spell с source = свой герой и sourceType heroPower, usedThisTurn = true, heroPowerUsed {player, cardId, target?}, затем drain/deaths/ауры; сброс флага в начале своего хода.

CardCatalog = ReadonlyMap<string, CardDef> из effects, вне MatchState. createEffectApi мутирует state; вне dispatch его клонирует вызывающий.
