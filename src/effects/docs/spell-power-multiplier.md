# Множитель заклинаний и силы героя

Аура: `{ scope: { kind: 'player', side: 'friendly' }, stat: 'spellAndHeroPowerMultiplier', op: 'multiply', value: 2 }`.
Текст из данных: «Удваивает урон и исцеление от ваших заклинаний и силы героя.»
validateCard требует player scope, multiply и положительное безопасное целое value.
Отсутствующее поле старого состояния означает 1 без мутации при чтении.
При создании Stat его база тоже 1; два источника дают ×4, один оставшийся — ×2.
Стандартные модификаторы, сроки, немота, transform и refreshAuras остаются общими.
Карта priest-14 «Архилитургист Валарис» использует эту ауру.

Только sourceType spell/heroPower: M = readStat(player, 'spellAndHeroPowerMultiplier').
Для остальных типов M = 1: кличи/хрипы/триггеры существ и оружия, обычные атаки.
Урон spell: `(Value + spellDamage) × M`; heroPower: `Value × M`.
Effects фиксирует M и итоговую величину перед попаданиями; split умножает общий урон, а не единицу попадания.
Число целей, добор, броня, стоимость и modifyStat множитель не используют.

Лечение получает исходную величину и HealingOrigin без предварительного умножения в effects.
Engine фиксирует healingToDamage, бонусы и M для всего списка, затем применяет:
- обычное лечение: `amount × M`, затем ограничение недостающим здоровьем;
- преобразованное лечение spell: `(amount + spellDamage) × M`;
- преобразованное лечение heroPower: `amount × M`.
Одна и та же величина не проходит множитель повторно при преобразовании.
Общий путь damage принимает необязательное `sourceType?: CardType`:
это происхождение вторичного Lifesteal, а не запрос повторного расчёта финального урона.
Lifesteal — отдельное лечение уже нанесённой величины: для spell/heroPower применяется M ещё раз.
Например, при M=2 базовый урон 3 даёт 6 урона и до 12 восстановления.
spellDamage вторично не добавляется, флаг lifesteal: true сохраняет защиту от рекурсии #133.
Детекторы новых типов Lifesteal не добавлены; [пути engine](../../engine/docs/spell-power-multiplier.md).

Ориентиры — общественная документация, не официальный свод Blizzard:
[Prophet Velen](https://hearthstone.wiki.gg/wiki/Prophet_Velen),
[Prophet Velen notes](https://hearthstone.wiki.gg/wiki/Template:Prophet_Velen_notes).
