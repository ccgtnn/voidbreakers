# Запросы, цели и операции

## Выбор целей и операции
query применяет AND относительно context.player; character = hero/minion, card = hand/deck/graveyard. Без zone выбирается board (hero/player/minion/weapon); off-board карты требуют zone. Соседи — индексы ±1 board; позиция центра сохраняется даже при летальном уроне/destroyed до физического удаления в deaths.
keyword берётся из keywords существа, иначе каталога; у персонажей keyword/status учитывают hasProperty; damaged — только hero/minion.
attackAtLeast учитывает модификаторы; чтение ленивых статов не мутирует state. not обрабатывает effects.
Удалённые/destroyed/существа с health ≤ 0 не выбираются и не изменяются по EntityRef; погибшие занимают слот до deaths.
source — атрибуция, может отсутствовать. deferWinner позволяет лечить героя с отложенным летальным уроном до deaths.
damage игнорирует immune, иначе снимает divineShield (shieldPopped) или даёт minionDamaged/heroDamaged с source. damageHero сам проверяет immune (включая усталость: fatigue растёт, урон/heroDamaged отсутствуют), затем тратит броню перед здоровьем; весь урон герою, включая усталость, идёт через него. По умолчанию проверяет победу сразу.
При бое, эффектах и обычном доборе проверка отложена до deaths; heal/armorGained/armorLost сообщают фактическое количество.
destroy помечает существ destroyed; оружие сразу удаляет общим destroyWeapon и переносит в graveyard (также при замене).
summon добавляет справа только minion из каталога; неизвестный id/занятые boardSlots ничего не делают. summonFromPool выбирает через RNG перед каждым призывом. distinct предпочитает id, которых ещё нет на столе владельца; если все представлены, выбирает из всего пула. Пустой пул и полный стол пропускаются.
transform создаёт экземпляр minion с новым instanceId в том же слоте и сохраняет attacksThisTurn и summonedOnTurn. Прежний экземпляр уходит без кладбища, событий смерти/призыва и хрипов. Новый получает характеристики, ключевые слова и способности определения карты. minionTransformed содержит ссылку на новый экземпляр, fromInstanceId, fromCardId и toCardId.
createCard кладёт в конец; top/bottom/random задают позицию, random использует RNG. Переполнение руки → graveyard/cardBurned. Успешные create/draw дают cardCreated/cardDrawn; карты в событиях — независимые снимки. Добор прекращается после конца матча.
discardRandom за каждый сброс выбирает экземпляр из оставшихся карт руки владельца через RNG матча и переносит его в graveyard. `cardDiscarded` содержит снимок карты. Пустая рука и нулевое количество не расходуют RNG.
spellDamage = stat игрока + keyword spellDamage живых своих существ: строка +1, объект +amount.
