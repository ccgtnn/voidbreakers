# Постоянный контроль существа

Минимальный эффект:
`{ type: 'takeControl', target: { type: 'chosen', filter: { kind: 'minion', side: 'enemy', zone: 'board' } } }`.
Текст из данных: «Получите контроль над выбранным существом соперника.»
EffectApi: `takeControl(player: PlayerId, target: EntityRef): void`.
Получатель — context.player; исполнитель разрешает цели и передаёт каждую в API.
Перенос постоянный, только для живого существа стола; engine проверяет вид/зону повторно.
validateCard требует kind minion и board для фильтра; разрешены source/eventTarget,
остальные строковые цели и off-board зоны запрещены. Длительности/обмена/возврата нет.
Карта priest-15 «Подчинение разлома» использует этот эффект и стоит 10 маны.

`EffectApi.currentRef?(ref: EntityRef): EntityRef | undefined` возвращает текущую живую позицию.
Engine ищет minion по уникальному instanceId на обоих столах; другие типы не меняют сторону.
resolveTargets использует эту операцию для source, eventTarget и выбранной цели при исполнении.
targetMatches также проверяет текущую ссылку, включая проверку статуса, с тем же приоритетом chosenTarget → eventTarget → source.
Сохранённые ссылки в EffectContext и вложенных AST не переписываются.
Выбор при розыгрыше по-прежнему проверяется по актуальной стороне и запретам stealth/elusive.
Предварительная проверка вместимости касается только простого целевого spell с одним takeControl;
будущие ветви/chooseOne/хрипы не проверяются рекурсивно по исходной вместимости.

[Перенос, атаки, сроки и нехватка места](../../engine/docs/take-control.md).
