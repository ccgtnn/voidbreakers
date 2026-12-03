# Структура матча

`structureSteps.ts` строит шаги из публичных событий и before/after; `structure`
в AnimationStep хранит только данные представления, items обычных эффектов не меняются.
`animationTiming.ts` хранит ANIMATION_MS, очередь реэкспортирует его для прежних клиентов.
Все времена и сдвиги старта умножаются на motionFactor (.2 при reduced-motion).
WAAPI и hover-переходы анимируют только transform/opacity; геометрия читается до полёта.

| Событие | Шаг | мс |
|---|---|---:|
| mulliganOffered / «Я готов» | mulliganDeal: колода → центральный веер | 300 + 100 × (N−1) |
| mulliganDone с заменами | mulliganReturn: отмеченные → колода | 300 |
| То же | mulliganReplace: новые → прежние места | 300 |
| Любой mulliganDone | mulliganSettle: ряд → рука владельца | 300 |
| Стартовая cardDrawn coin | coinToss: подброс/вращение/карта | 900 |
| То же, после подброса | coinFly: центр → рука второго игрока | 300 |
| Своя discoverOffered в свой ход | discoverEnter: затемнение/веер | 250 |
| Своя discoverChosen | discoverPick: выбранная → рука | 300 |
| То же, параллельно полёту | discoverDismiss: остальные растворяются | 150 |
| Auto/чужая discoverChosen | discoverAuto: вспышка над героем | 250 |
| То же | discoverFly: герой → рука | 300 |
| matchEnded после impact | heroCrack: трещины с лучами | 400 |
| То же | heroShatter: 8 фрагментов портрета | 800 |
| То же | resultBanner: затемнение и результат | 800 |
| После баннера | resultButtons: кнопки появляются | 250 |

Замены не создают второй обычный draw. При нуле замен остаётся только settle.
Монета всегда показывается лицом, включая получение ботом; остальные чужие карты скрыты.
DiscoverEnter добавляется после боевых эффектов, чтобы окно не перекрывало последствия.
Выбор доступен только после входа; у auto/бота нет центрального окна.

Hot-seat откладывает первый вход до «Я готов». `useChoicePresentation.ts` запускает
вход через тот же playback без dispatch; store помнит показанные варианты до choose/reset.
При замене устройства новая рука остаётся скрытой до передачи.
`structureHand.ts` проецирует завершённые settle/coinFly/discoverPick/discoverFly,
пока shown удерживает исходный снимок. Обычные доборы дополняет handPresentation.

`StructureEffects` рисует Монету и фрагменты; `MatchResult` — итог и кнопки.
Победа — золото/8 искр, поражение — треснувший стальной щит, ничья нейтральна.
Hot-seat подписывает победителя по имени. Кнопки отсутствуют до resultButtons.
Ваш ход отслеживает только зафиксированный shown и дополнительно ждёт busy/handoff:
первый баннер появляется после Монеты и первого добора. Skip/reset отменяют всю очередь.
Проверки без DOM: structureQueue/structurePresentation.test.ts и presentation.test.ts.
