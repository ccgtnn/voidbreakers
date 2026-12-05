# Секреты

Секрет — spell с отложенной одноразовой способностью `CardDef.secret?: Ability`.
Обычные `abilities` сохраняют свой путь, включая эффекты розыгрыша.
Пример мины, без привязки к id:
```ts
secret: {
  trigger: { on: 'beforeAttack', who: 'enemy', targetKind: 'hero' },
  effects: [{ type: 'damage', amount: 2,
    target: { type: 'all', filter: { kind: 'character', side: 'enemy' } } }]
}
```
Текст: «Секрет: когда враг атакует вашего героя, нанесите 2 ед. урона всем вражеским персонажам.»
`validateCard` требует spell, событийный триггер, непустой список эффектов;
явный activeIn допускает только ['secret']. Выбранной игроком цели при реакции нет.
Ограничения beforeAttack на discover/chooseOne остаются общими, в том числе в if.

`Zone.secret` — отдельная зона карт; не рука и не стол существ.
`maxSecrets` — характеристика игрока, база 5, изменяется обычными модификаторами.
Регистрация, доступность и раскрытие — [engine](../../engine/docs/secrets.md).

`secretRevealed` сообщает о раскрытом секрете, who/eventTarget — его карта,
whose — владелец. Оружию достаточно `who: 'friendly'`, эффект — обычный
`modifyStat source/durability/add/1/permanent`; отдельного эффекта карабина нет.
Реакция не считается новым розыгрышем заклинания. Урон читает актуальные
spellDamage и spellAndHeroPowerMultiplier через обычный путь spell.

Примитив реализован в effects+engine. 05.12.2026 hunter-05/08 подключены
данными в content, с приватными жетонами UI и моделью неизвестных секретов AI.
