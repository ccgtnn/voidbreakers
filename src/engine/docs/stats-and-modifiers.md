# Сущности, характеристики и модификаторы

## Сущности и характеристики
CardInstance: instanceId/cardId, ленивые stats из каталога при первом модификаторе; неизвестный id/отсутствующий stat даёт базу 0. MinionState: owner, stats.attack/health/cost, damage, изменяемые keywords/statuses, summonedOnTurn, attacksThisTurn, triggers. Публичный hasProperty(entity, name) из index.ts проверяет keywords ИЛИ statuses: stealth, poisonous, lifesteal, taunt, divineShield, windfury, charge, rush.
health — максимум; текущее здоровье = getStat(health) − damage. WeaponState содержит stats.attack/durability. hero.health в API = hero.maxHealth; прочие характеристики — hero.stats. Атака героя = stats.attack + атака оружия.
Игрок: weapon|null, triggers, counters; tempMana с базой 0, доступная мана = manaCrystals + getStat(tempMana) − manaSpent. *ThisTurn сбрасываются в начале хода владельца, *ThisMatch сохраняются.
Розыгрыш увеличивает cardsPlayed*, spellsCast* для заклинаний, manaSpentThisTurn; смерти — minionsDied*.
getStat: последний set → multiply → add → max (нижние границы) → min (верхние), затем floor и минимум 0. Нижняя граница max ограничена значением после этапа set (без set — базовым), поэтому не может поднять характеристику выше этого baseline. Внутри группы сохраняется порядок массива. Обычные Modifier.id из nextModifierId, aura: true имеет стабильный ID.
