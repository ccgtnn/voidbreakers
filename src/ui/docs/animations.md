# Анимации читаемости и механик

`store.match` — истина для интерактивного поля, legalActions и бота.
`store.shown` держит before активного пакета; после всего FIFO — последний after.
`shownViewer` сохраняет сторону показа; затем в hot-seat появляется передача.
`animationQueue.ts` строит шаги чисто из MatchEvent и публичного каталога UI.
Соседние события фазы идут параллельно; служебные пропускаются, фазы/волны хрипов упорядочены.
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
| Карта бота из руки | castShow перед остальными фазами | 1320 |
| frozen: statusGained / statusLost expired | freeze / thaw: лёд и осколки | 300 / 250 |
| statusLost divineShield consumed | shieldPop: купол/осколки | 300 |
| statusGained divineShield / taunt; statusLost stealth | shieldGain / taunt / smoke | 250 |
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
Рука показывает match без добавления завершённых исторических доборов.
`animationPlayback.ts` держит шаг, завершённые эффекты и таймер фазы.
Очередь ждёт конец FLIP, в том числе между приземлением из руки и следующей фазой.
Пропуск/reset отменяют таймер и удержания; shown получает конечный снимок.
animationBusy блокирует бота/timeout и настройки; обычный ввод человека его не ждёт.
Бот ждёт флаг с проверкой раз в 50 мс, затем botPause; длительности не заменяют флаг.
boardTokens проецирует только снимки показа; живой BoardRow читает match без проекций.
Transform заменяет fromInstanceId/fromCardId на target/toCardId в прежнем слоте;
цепочка замен идёт последовательно, даже если промежуточного id уже нет в after.
`mechanicView.ts` проецирует статусы: текущий эффект рисует накладка,
завершённый — постоянная корка/щит/маскировка/бастион. Снимки не мутируются.
Сон определяется публичными summonedOnTurn, attack, health и hasProperty;
charge/rush, frozen/dormant, нулевая атака и погибшие исключены, сторона не важна.
animationView меняет числа только исторических тел; актуальные характеристики берутся из match.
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
Origin сохраняется между выбором позиции и цели. ArmorHit использует разбивку события,
при её отсутствии — разницу брони снимков; красная клякса содержит только healthDamage.
Приземление: карта сжимается в фишку, пыль и сдвиг стола 2.5 логических px;
легендарная даёт золотые искры/вспышку. Частицы и движение только transform/opacity.
Муллиган, Монета, Раскопка и конец матча — [структура матча](match-structure.md).

Решение пользователя 04.12.2026: FIFO и неблокирующий ввод человека включены.
Успешный dispatch вызывает enqueue, ошибка ничего не добавляет, пустой показ держит порядок.
Пакет хранит before/after, события, viewer/bot/origin и скорости при постановке.
shown — before активного пакета; animationAfter/animationEvents принадлежат только ему.
Потребители эффектов не читают match последующих пакетов и не собирают MatchState из событий.
Переход пакетов сохраняет busy до конца хвоста и FLIP, включая приземление → боевой клич.
Pause/resume сохраняют хвост; skip фиксирует последнее принятое состояние, reset удаляет хвост.
Старые callbacks/удержания изолированы; replay start/startSteps явно заменяют показ.
Согласованная цель: актуальное поле сразу, старые эффекты поверх, бот ждёт весь показ после endTurn.
HistoricalCharacters удерживает тела/геометрию активных instanceId, скрытые при наличии живого.
Исчезнувшее тело продолжает motion, без data-input; HistoricalChoice рисует старый выбор inert.
