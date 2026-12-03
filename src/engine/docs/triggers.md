# Триггеры

## Триггеры
Источники: способности существ/оружия board (activeIn по умолчанию ['board']), карты hand/deck при явном activeIn, addTrigger сущности/игрока.
spell/battlecry запускает только розыгрыш, deathrattle — только deaths; silenced отключает способности существа, включая хрипы.
Летальный удар ещё вызывает триггеры до удаления существа; удалённый источник не слушает minionDied.
Один dispatch: FIFO новых событий, способности события по instanceId владельца, при равенстве каталог перед регистрациями в порядке добавления. Новые события эффектов идут в хвост; drain читает только новые. Общий лимит 200 (включая хрипы) на всё действие и обе границы хода.
201-я попытка даёт одно triggerLimitReached и не исполняется; оставшиеся способности пропускаются, погибшие удаляются.
addTrigger хранит копии ability/once/исходного source и sourceType его карты при регистрации; у player/hero получает ID из nextInstanceId.
Сопоставление/порядок/player относятся к владельцу; исполнение регистрации использует исходные source/sourceType, даже после его смерти.
Для источника без карты тип определяется kind minion/weapon, иначе 'spell'. once удаляется после первого исполнения.
Обычный EffectContext: player/source владельца, sourceType его карты, eventTarget из таблицы. who по умолчанию source, у оружия — его герой. who friendly/enemy/any проверяет субъект; whose — сторону относительно владельца (без поля любую). Без субъекта who не применяется. cardPlayed/minionSummoned с who friendly/any исключают само существо-источник; who source сохраняет самосрабатывание.
targetKind требует eventTarget, character = hero/minion; cardPlayed сохраняет identity source по instanceId при переходе на board.
Усталость не имеет source и не вызывает dealtDamage; heroDamaged содержит source только при атрибутированном уроне.

| trigger.on | Событие | Субъект (who) | eventTarget (targetKind) | Сторона (whose) |
| --- | --- | --- | --- | --- |
| damaged | minionDamaged / heroDamaged | Получивший урон | Он же | Получивший урон |
| dealtDamage | minionDamaged / heroDamaged | Источник урона | Получивший урон | Источник урона |
| beforeAttack | attackDeclared | Атакующий | Защитник | Атакующий |
| afterAttack | attackCompleted | Атакующий | Защитник | Атакующий |
| afterSpell | spellResolved | — | — | Заклинатель |
| turnStart | turnStarted | — | — | Активный игрок |
| turnEnd | turnEnded | — | — | Активный игрок |
| cardDrawn | cardDrawn | Карта | Она же | Владелец карты |
| cardPlayed | cardPlayed | Карта | Она же | Владелец карты |
| minionSummoned | minionSummoned | Существо | Оно же | Владелец существа |
| minionDied | minionDied | Существо | Оно же | Владелец существа |

beforeAttack исполняется после объявления и снятия stealth; тот же процессор drain/settle разрешает все события, хрипы и волны смертей до урона. Хрипы уничтоженного оружия берутся из определения и сохранённых регистраций в graveyard при weaponDestroyed; используют исходный source и общий бюджет 200.
