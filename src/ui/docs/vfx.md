# Выходы и стихии

`game/vfx.ts` содержит только таблицы и детерминированные lookup-функции.
`entranceKind(card)` берёт PERSONAL_ENTRANCES[cardId], иначе legendary по редкости
или default. Персональная таблица пока пустая; зарезервированы personal:<id>.
`spellElement(card)` берёт SPELL_ELEMENTS, иначе mage→arcane, warrior→physical,
paladin→arcane, hunter→physical, neutral→arcane. Выбор стихии не меняет игровые эффекты.

| cardId | Стихия |
|---|---|
| warrior-01 | armor |
| warrior-02 | armor |
| warrior-03 | physical |
| warrior-05 | physical |
| warrior-06 | armor |
| warrior-08 | armor |
| warrior-12 | physical |
| mage-01 | arcane |
| mage-02 | frost |
| mage-03 | arcane |
| mage-06 | frost |
| mage-07 | frost |
| mage-08 | arcane |
| mage-09 | arcane |
| mage-10 | frost |
| mage-11 | frost |
| mage-13 | arcane |
| mage-14 | frost |
| coin | arcane |
| paladin-02 | arcane |
| paladin-04 | heal |
| paladin-05 | arcane |
| paladin-07 | arcane |
| paladin-09 | arcane |
| paladin-10 | arcane |
| paladin-12 | arcane |
| hunter-01 | arcane |
| hunter-02 | arcane |
| hunter-06 | arcane |
| hunter-07 | arcane |
| hunter-09 | arcane |
| hunter-11 | arcane |

Стили fire и shadow пока не используются. Frost выбран для льда и бонуса по frozen,
armor — щитовых ударов/получения брони, physical — вихря и уничтожения отрядов.

`castSteps.ts` связывает cardPlayed с minionSummoned по instanceId и классифицирует
castShow. Свои заклинания показываются 400 мс уменьшенными; hot-seat прежний.
Карта бота: [решение 04.12.2026 и контракт](bot-card-reveal.md), 160 + 1000 + 160 мс.
Существа бота/соперника показываются перед приземлением. Жетоны не получают показ
или персональный выход. `playedHandIds` скрывает разыгранную карту из старой руки.
`animateCast.ts` использует точку отпускания либо геометрию прежней руки.
Стандартное приземление 450 мс, легендарное 700; жетоны сохраняют 300 мс.

`spell-vfx.css` (волна): frost — голубые осколки/иней; arcane — руны и бирюзовые искры;
fire — оранжевое пламя; heal — золотисто-зелёные лучи вверх; armor — стальной блеск;
physical — белый росчерк; shadow — тёмно-фиолетовый дым.
На волну/броню приходится 6 частиц или 10 частиц приземления (≤12).
Размеры/цвета задаются CSS-переменными; WAAPI анимирует только transform/opacity.
Времена — ANIMATION_MS; reduced-motion даёт .2, кроме чтения карты бота.
Пропуск отменяет эффекты.
Одиночные снаряды: [решение 04.12.2026 и схема](projectiles.md).

`minionTransformed` использует общую накладку MechanicEffects: простая вспышка
на новом data-character в прежнем слоте; без частиц, выхода карты и приземления.
Проекция берёт чистый облик toCardId из каталога, не будущие статусы/урон after.
Градиент, масштаб и пик прозрачности — --transform-flash-* в vars.css;
время — ANIMATION_MS.transform, reduced-motion оставляет только прозрачность.
Очередь завершается по таймеру даже без VFX; skip отменяет WAAPI и таймеры.
