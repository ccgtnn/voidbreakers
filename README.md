# VoidBreakers

Каркас браузерной карточной игры на TypeScript strict, Vue 3, Vite и Vitest.
Требуется Node.js 24 и npm. Зависимости фиксируются в package-lock.json.

```sh
npm ci
npm run dev
npm test
npm run build
npm run ctx
```

Вход приложения — src/main.ts. Каждая зона имеет публичный index.ts и README.
Правила зависимостей проверяются в tests/boundaries.test.ts.
Все CSS-значения задаются переменными src/ui/styles/vars.css.

RNG хранит изменяемое состояние обычным объектом, пригодным для JSON и копирования.
Схема сохранений имеет версию 1. Реестр миграций пуст, старые версии без
соответствующей миграции вызывают ошибку. Тест цепочки использует подставные миграции.

Push в main запускает тесты с лимитом 60 секунд, сборку и публикацию GitHub Pages.
В Settings → Pages источником публикации должен быть GitHub Actions.
Путь сборки настроен на /voidbreakers/.
