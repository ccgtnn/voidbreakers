# Анимации читаемости и механик

`store.match` — логическая истина для legalActions и бота.
`store.shown` держит снимок до dispatch до окончания очереди, затем снимок после.
`shownViewer` сохраняет сторону показа; затем в hot-seat появляется передача.
Промежуточные MatchState не вычисляются.
`animationQueue.ts` строит шаги чисто из MatchEvent и публичного каталога UI.
Соседние визуальные события одной фазы объединяются параллельно;
служебные пропускаются, порядок разных фаз и волн хрипов сохраняется.
`animationMechanics.ts` классифицирует механики и считает уникальные цели заклинания.
Базовые длительности — ANIMATION_MS в `animationTiming.ts` (реэкспорт из очереди):

| Событие | Шаг | мс |
|---|---|---:|
| attackDeclared | attack: замах/рывок/отскок | 350 |
| heroDamaged (здоровье) / minionDamaged / healed | impact: кляксы/пульс | 500 |
| heroDamaged armorAbsorbed > 0 | armorHit перед здоровьем, раскол при 0 | 300 |
| minionTransformed | transform: вспышка в прежнем слоте с новым id | 300 |
| minionDied / призыв эффектом | death / summon | 450 / 300 |
| Существо из руки / легендарное из руки | summon с приземлением | 450 / 700 |
| Свое заклинание / карта бота из руки | castShow перед остальными фазами | 400 / 1320 |
| statusGained frozen | freeze: нарастание льда | 300 |
| statusLost frozen expired | thaw: трещины и осколки | 250 |
| statusLost divineShield consumed | shieldPop: купол/осколки | 300 |
| statusGained divineShield / taunt | shieldGain / taunt | 250 |
| statusLost stealth | smoke: рассеивание | 250 |
| Остальные statusGained / statusLost | statusFlash | 200 |
| cardDrawn / cardBurned | draw / burn | 450 / 600 |
| Последовательные полёты карт | drawStagger: смещение старта | 120 |
| fatigueDamage | fatigue: вспышка колоды перед impact | 250 |
| cardPlayed spell с target | projectile: дуга перед последствиями | 350 |
| Spell без target, 3+ разных персонажа | wave + impact/статусы параллельно | 500 |
| heroPowerUsed / armorGained | power / armor | 250 |
| weaponDestroyed | weaponBreak: раскол значка | 350 |
| Существо призвано в текущем ходу | sleep: «Z z z», бесконечно | 1500 |
| Сдвиг соседей / баннер хода / пауза бота | move / banner / botPause | 150 / 800 / 700 |

shieldPopped/unfrozen используют statusLost; transform не создаёт death/summon.
Щит не создаёт кляксу урона. Волна покрывает затронутую половину/обе половины.
Финальный пустой move после смерти даёт соседям время на FLIP.
Фаза полётов длится до приземления последней карты, включая смещение старта.
Свои карты летят лицом, чужие — рубашкой; Монета видна обеим сторонам.
`handPresentation.ts` добавляет завершённые доборы до фиксации shown.

`animationPlayback.ts` держит шаг, завершённые эффекты и таймер фазы.
Очередь ждёт фактический конец FLIP; дедлайн не обрезает движение.
Пропуск/reset отменяют таймер и удержания; shown получает конечный снимок.
`animationBusy` блокирует act; inputBusy добавляет botBusy.
Пустой стол/ряд пропускает анимации. Бот ждёт флаг с проверкой раз в 50 мс,
после окончания выдерживает botPause; длительности не заменяют проверку флага.

`boardTokens.ts` проецирует смерти, призывы и превращения без изменения shown.
Transform заменяет fromInstanceId/fromCardId на target/toCardId в прежнем слоте;
цепочка замен идёт последовательно, даже если промежуточного id уже нет в after.
`mechanicView.ts` проецирует статусы: текущий эффект рисует накладка,
завершённый — постоянная корка/щит/маскировка/бастион. Снимки не мутируются.
Сон определяется публичными summonedOnTurn, attack, health и hasProperty;
charge/rush, frozen/dormant, нулевая атака и погибшие исключены, сторона не важна.
`animationView.ts` показывает конечное здоровье затронутых персонажей поверх shown.
`useBoardMotion.ts` делает FLIP соседей и отменяет его при пропуске.

`AnimationLayer` после nextTick запускает animateStep и animateMechanics.
DOM-адаптер читает геометрию сцены/колоды/персонажей, затем использует WAAPI.
`MechanicEffects` рисует карты, купола, дым, волну и осколки без ввода.
CharacterNumbers рисует кляксы текущего шага; TurnBanner не блокирует ввод.
История публикуется после снятия animationBusy, включая skip, см. history.md.

Анимируются только transform/opacity. Размеры/цвета — CSS-переменные.
prefers-reduced-motion даёт .2 временам и задержкам, кроме чтения карты бота;
сложные траектории заменены прозрачностью, пульсация конца хода отключена.
Тесты tests/ui/animation*.test.ts: реальные dispatch/API, каталог, fake timers, без DOM.

Скорость и синхронизация — [контракт](animation-speed.md); выходы и стихии — [VFX](vfx.md).
Контекст очереди содержит before/after, viewer/bot и необязательную точку отпускания;
она сохраняется между выбором позиции и цели. ArmorHit использует разбивку события,
при её отсутствии — разницу брони снимков; красная клякса содержит только healthDamage.
Приземление: карта сжимается в фишку, пыль и сдвиг стола 2.5 логических px;
легендарная даёт золотые искры/вспышку. Частицы и движение только transform/opacity.

Муллиган, Монета, Раскопка и конец матча — [структура матча](match-structure.md).
