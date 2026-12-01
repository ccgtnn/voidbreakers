# engine

Чистые детерминированные функции состояния, действий и очереди событий.
Публичный контракт — dispatch(state, action) → { state, events } через index.ts.
Разрешены зависимости только от публичных API shared и effects.
Случайность поступает только через RNG из состояния матча, реализованный в shared.
Запрещены DOM, Vue, таймеры и Math.random.
Для нового матча вызвать dispatch(createMatchState(), { type: 'startMatch', seed, decks }).
