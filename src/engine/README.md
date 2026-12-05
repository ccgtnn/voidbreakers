# engine

Чистый детерминированный контракт через index.ts: dispatch(state, action, catalog) → { state, events, error? }.

## Публичный API

- Действия: `dispatch`, `createMatchState`, `legalActions`, `createEffectApi`; типы `Action`, `DispatchResult`, `StartMatchAction`, `PlayCardAction`, `AttackAction`, `HeroPowerAction`, `ChoiceAction`, `PendingChoice`, `MatchEvent`.
- Состояние и сущности: `createCardInstance`, `createMinion`, `getHeroHealth`, `getMinionHealth`; типы `MatchState`, `PlayerState`, `PlayerStats`, `HeroState`, `CardInstance`, `PlayerId`, `Winner`, `CardCatalog`, `EntityStats`, `MinionState`, `WeaponState`, `StoredStatus`, `RegisteredTrigger`.
- Характеристики: `getStat`, `createStat`, `hasProperty`, `activeKeywords`; типы `Stat`, `Modifier`.

## Главные инварианты и правила

Зависимости только от публичных shared/effects; RNG хранится в MatchState. DOM, Vue, таймеры, Math.random запрещены.
Права проверяются до эффектов; отказ возвращает исходный state, [], error. Внутренние функции мутируют рабочую копию. endTurn — только активному; concede — любому игроку матча, побеждает соперник. main изменяется только через PR.
Инвариант: createMatchState и любое состояние, возвращённое dispatch (включая startMatch), содержат актуальные ауры; dispatch пересчитывает их в конце каждого действия, legalActions/actionError читают переданное состояние без проекции и клонирования.
CardCatalog = ReadonlyMap<string, CardDef> из effects, вне MatchState. createEffectApi мутирует state; вне dispatch его клонирует вызывающий.

## Темы

- [Секреты](docs/secrets.md) — установка, раскрытие, лимиты и очередь реакций.

- [Матч и сила героя](docs/match-and-hero-power.md) — старт матча, права действий, стоимость и активация силы героя.
- [Выберите эффект](docs/choose-one.md) — контракт choose с целью, RNG и продолжение розыгрыша.
- [Ходы, легальные действия и выборы](docs/turn-and-choices.md) — муллиган, Раскопка, pendingChoices и границы хода.
- [Сущности, характеристики и модификаторы](docs/stats-and-modifiers.md) — stats, getStat, порядок модификаторов и счётчики.
- [Запросы, цели и операции](docs/queries-and-targets.md) — query, EntityRef, урон, лечение, призыв и создание карт.
- [Ауры и длительности](docs/auras-and-durations.md) — пересчёт аур, источники, сроки модификаторов и заморозка.
- [Преобразование лечения в урон](docs/healing-to-damage.md) — порядок расчёта, происхождение и Lifesteal.
- [Множитель заклинаний и силы героя](docs/spell-power-multiplier.md) — база 1, формулы и взаимодействие с преобразованием.
- [Розыгрыш, бой и смерти](docs/combat-and-deaths.md) — playCard, attack, оружие, turnEnd/turnStart и волны deaths.
- [Постоянный контроль существа](docs/take-control.md) — перенос, ссылки, сроки, готовность и полный стол.
- [Триггеры](docs/triggers.md) — регистрация, порядок FIFO, контекст и таблица событий.
- [Производительность](docs/performance.md) — bench, профиль, копирование и временные данные.
