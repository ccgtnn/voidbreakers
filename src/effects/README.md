# effects

Типы, исполнение и генерация русского текста карточных эффектов.

## Публичный API

- Все типы из `types/entities`, `types/effects`, `types/cards`, `api` и `run/handlers`.
- Исполнение и цели: `runEffects`, `effectHandlers`, `UnsupportedEffectError`, `validTargets`, `requiresTarget`, `resolveAuraTargets`, `evaluateValue`.
- Карты: `describeCard`, `describeEffects`, `validateCard`.

## Главные инварианты и правила

Карта — данные; новая механика = новый член Effect/StatusName/TriggerEvent/Value/Condition/StatName/KeywordName/CardType/Zone, без переделки существующих. Условий по id нет.
Зависимости: только публичный shared; engine, content и UI запрещены. Весь публичный API — index.ts.

## Темы

- [Секреты](docs/secrets.md) — отложенная способность, раскрытие и отдельная зона.

- [Выберите эффект](docs/choose-one.md) — варианты, цели и продолжения исполнения.
- [Кирпичики, значения и EffectApi](docs/bricks.md) — эффекты, Value, пулы, Раскопка и временная мана.
- [Копирование из колоды](docs/copy-from-deck.md) — контракт, независимые копии и ограничения руки/колоды.
- [Цели и фильтры](docs/targets-and-filters.md) — target, query, requiresTarget и validTargets.
- [Постоянный контроль существа](docs/take-control.md) — takeControl, цели и текущие ссылки.
- [Статусы, триггеры и ауры](docs/triggers-and-auras.md) — длительности, addTrigger и resolveAuraTargets.
- [Лечение вместо здоровья наносит урон](docs/healing-to-damage.md) — аура, происхождение heal и массовые эффекты.
- [Множитель заклинаний и силы героя](docs/spell-power-multiplier.md) — урон, лечение и взаимодействие с Lifesteal.
- [Генератор текста](docs/text-generator.md) — describeCard, шаблоны, согласование и объединение эффектов.
- [Покрытие механик и план расширений](docs/mechanics-coverage.md) — таблица существующих выражений и необходимых расширений.
