# Секреты охотника — утверждено 05.12.2026

Карты Ирги Хартры, hunter / flawless:
- hunter-05 «Резонансная мина»: spell, 2 маны, common.
  CardDef.secret: beforeAttack / enemy / hero, damage 2 всем enemy character.
- hunter-08 «Карабин Безупречных»: weapon, 3 маны, 3/2, rare.
  secretRevealed / friendly, modifyStat source/durability/add/1/permanent.

Оба определения используют готовые примитивы, без условий по ID.
Арт: public/art/cards/hunter/05.webp и 08.webp. Текст генерирует describeCard.
Мина не имеет обычного эффекта розыгрыша: урон только при раскрытии.
Карабин реагирует лишь на свой раскрытый секрет, без нового spellResolved.

Утверждённая замена в starter-irga от 05.12.2026:
+ hunter-05 ×2, hunter-08 ×2;
− neutral-01 ×2, neutral-05 ×2.
Строго 30 карт; прочий состав, характеристики и баланс сохранены.
Нейтральные остатки: neutral-02 ×1, neutral-14 ×2, neutral-04 ×2.

Тесты hunter.test.ts: каталог, класс/фракция/редкость, validateCard,
генерируемый текст и точный состав колоды; hunter-secrets.test.ts:
реальный dispatch обеих сторон, установка, запрет дубля, раскрытие,
массовый урон и собственная/чужая реакция карабина.
Приватность и FIFO проверяются tests/ui/secret*.test.ts.
