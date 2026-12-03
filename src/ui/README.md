# ui

Только отображение и ввод, без игровой логики.

## Публичный API

- Сцена: `App`, `BattleScreen`, `MatchOverlays`.
- Персонажи и карты: `Hero`, `Slot`, `BoardRow`, `HandRow`, `CardView`, `MinionToken`.
- Элементы интерфейса: `ManaColumn`, `Deck`, `EndTurnButton`, `TurnLog`.
- Представление: `artUrl`, `statColor`.

## Главные инварианты и правила

Анимации воспроизводят события из журнала engine.
Все размеры и цвета задаются переменными из styles/vars.css.
Разрешены Vue и публичные API shared, content, effects, engine, ai, meta.
Запрещены импорты внутренних файлов других зон и самостоятельное изменение правил матча.
Публичные компоненты экспортируются через index.ts.

## Темы

- [Анимации](docs/animations.md) — shown, очередь событий, пропуск и ожидание бота.
- [Структура матча](docs/match-structure.md) — муллиган, Монета, Раскопка и конец матча.
- [VFX](docs/vfx.md) — реестр выходов, стихии заклинаний и показ разыгранной карты.
- [История ходов](docs/history.md) — значимые действия, итог матча, Раскопка и предпросмотр по наведению/касанию.
- [Карты и представление](docs/cards-and-presentation.md) — props CardView/MinionToken, масштаб, арт и переменные оформления.
- [Состояние, раскладка и сцена](docs/layout-and-scene.md) — store, selectors, смотрящий, стол, рука и журнал.
- [Ввод и управление](docs/interaction-and-controls.md) — машина выбора, controls, оверлеи и обратная связь.
- [Таймер хода и настройки](docs/turn-timer.md) — фитиль, тайм-аут, ожидание очереди и хранение переключателя.
- [Режим против бота](docs/bot-mode.md) — стороны, botRunner, блокировка ввода и таймеры.
- [PWA и офлайн](docs/pwa.md) — service worker, кэширование, обновления, fullscreen и landscape.
