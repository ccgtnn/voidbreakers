# Кирпичики, значения и EffectApi

Кирпичики: damage/heal, gainArmor/loseArmor, draw, gainManaCrystal, discard, destroy, modifyStat, addKeyword, addStatus/removeStatus, transform, summon, equipWeapon, createCard, destroyWeapon, if, addTrigger, discover, chooseOne (см. [контракт](choose-one.md)).

Value: число, armor (multiplier → округление вниз → max), count (число уникальных целей × multiplier, затем max; multiplier по умолчанию 1, без округления), counter (имя определяет счётчик матча/хода). Значения вычисляются перед каждым кирпичиком; if проверяет chosenTarget → eventTarget → source; counterAtLeast — свой счётчик.

EffectApi — синхронный контракт без состояния effects; все изменения/ограничения/модификаторы/ауры выполняет engine. add/set/multiply/min/max — арифметика со значением; max задаёт нижнюю границу. Ауры применяются по порядку данных.
createCard.pool — явный массив id, выбор через api.random(); пустой пул пропускается. discover.pool — фильтр class/cardType выбора. Пулы и CardDef поставляет content; карта здесь не создаётся.
copyFromDeck {side: Side, count: Value} — копии из колоды в руку владельца; [контракт и границы engine](copy-from-deck.md). Это отдельная операция, без подмены createCard или draw.
Метод EffectApi.discover необязателен; без него исполнитель бросает UnsupportedEffectError. При наличии discover вызывает api.discover(context.player, pool, then ?? [], context); engine выбирает варианты, ждёт игрока и исполняет then с выбранной картой в eventTarget.
discover обязан быть последним эффектом в своём списке; validateCard(card, lookup?) → string[] проверяет все abilities, ветви if/else, discover.then и addTrigger рекурсивно. Функция экспортирована через index.ts; выполнение выбора/пауза — engine.
tempMana — мана сверх кристаллов; Монета: modifyStat friendlyPlayer/tempMana/add/1/thisTurn → «Получите 1 кристалл маны до конца хода». Расход/учёт — engine.

equipWeapon {cardId} → api.equipWeapon(context.player, cardId): оружие получает владелец эффекта, в том числе хрипа на чужом ходу. Неизвестный id или не-оружие — тихий no-op; проверка каталога и создание instanceId — engine. Смена оружия уничтожает прежнее с его хрипами, затем экипирует новое с attack/durability определения.
validateCard с lookup(id) → CardDef | undefined проверяет, что каждый equipWeapon ссылается на существующее оружие, включая вложенные списки. Без lookup проверка ссылки недоступна.

addKeyword {target, keyword, duration} → api.addKeyword: выдаёт существу KeywordName, включая простой spellDamage (+1). Числовой spellDamage остаётся врождённым Keyword или stat. Герои/карты не получают слово; сроки, расход и немота — engine.
Condition countAtLeast {filter, value} считает уникальные сущности относительно context.player и сравнивает число с value (≥). В if/else исполняется ровно одна ветвь с общей chosenTarget; условный урон 5/3 — один damage, поэтому щит поглощает весь удар.

CardDef.overload — целое неотрицательное число кристаллов на следующий ход владельца. Накопление и блокировка — engine.
transform {target, cardId} вызывает api.transform для разрешённых целей. summon {pool, count?, distinct?} вызывает api.summonFromPool для каждого призыва; count по умолчанию 1, случайность и проверка стола — engine. С lookup validateCard требует существующий minion для transform.cardId и каждого id summon.pool, в том числе во вложенных списках.

03.12.2026 — сброс выбирает случайные карты из руки владельца эффекта. `discard {count: Value, random: true}` вычисляет количество один раз и вызывает `api.discardRandom`. Для 1 и 2 текст — «Сбросьте случайную карту.» и «Сбросьте две случайные карты.».

`if { condition: { type: 'targetDied' } }` сразу следует за нераспределённым `damage` по одному выбранному или одному случайному существу (`filter.kind: 'minion'`). `validateCard` проверяет соседство внутри того же списка заклинания или боевого клича, включая ветви. Исполнитель передаёт конкретную цель и удар в `EffectContext.resolveDamageDeath`, затем выбирает ветвь по результату этого удара.

`{ type: 'targetStat', stat: 'attack' }` читает атаку выбранной цели через `EffectApi.readStat`. Для `damage` сразу после `destroy` с целью `chosen` в том же списке исполнитель сохраняет атаку непосредственно перед уничтожением и передаёт её как базовый урон всем получателям. Если цель уничтожения недоступна, этот урон пропускается.

`gainManaCrystal {count: 1, full: false}` → `api.gainManaCrystal`: постоянный пустой кристалл владельцу эффекта. Пока разрешена только эта пара параметров (validateCard); count > 1 и полные кристаллы требуют отдельного решения. При уже достигнутом maxMana вместо кристалла выполняется один обычный добор (переполнение/усталость — engine). Источник: «Разрастание колонии», druid-05, страница друида в Notion `42ba350036ef8109b41ae22198fef006`; упрощение при пределе согласовано в handoff.

## Текущее здоровье

Value `{type: 'targetStat', stat: 'health'}` читает текущее оставшееся здоровье
chosenTarget на момент исполнения через `api.readStat(target, 'health', 'current')`.
Без chosenTarget значение 0; eventTarget/source его не заменяют.
`readStat(target, 'health')` по-прежнему читает характеристику здоровья (максимум),
без вычитания урона. Необязательный mode: 'current' документирован для health
персонажей (hero/minion); для остальных характеристик режим не требуется.
targetStat/attack сохраняет двухаргументное чтение и снимок перед destroy.
Снимок перед destroy не распространяется на targetStat/health.
Выражение: modifyStat выбранного существа, health/add,
value: `{type: 'targetStat', stat: 'health'}`, duration: permanent.
Прибавляется остаток здоровья: 3 из 5 → 6 из 8, полученный урон остаётся 2.
Это усиление, а не heal; обычный modifyStat/multiply не меняется.
mode: 'current' реализован в engine; [чтение и модификаторы](../../engine/docs/stats-and-modifiers.md).
Карта priest-06 «Укрепление оболочки» использует это выражение.
