import { readdirSync, readFileSync } from 'node:fs';
import { basename, extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CODE_LINE_GOAL, countLines, LINE_LIMITS, sourceLineLimit } from './source-limits.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const sourceRoot = join(root, 'src');
const codeExtensions = new Set(['.ts', '.vue', '.css']);
const zones = ['shared', 'content', 'effects', 'engine', 'ai', 'meta', 'ui'];

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => {
      const path = join(directory, entry.name);
      return entry.isDirectory() ? walk(path) : [path];
    });
}

function inspect(path) {
  const text = readFileSync(path, 'utf8');
  return { path, lines: countLines(text), bytes: Buffer.byteLength(text) };
}

function projectPath(path) {
  return relative(root, path).split(sep).join('/');
}

const sourceFiles = walk(sourceRoot).map(inspect);
const codeFiles = sourceFiles.filter(({ path }) => codeExtensions.has(extname(path)));
const testLines = walk(join(root, 'tests'))
  .filter((path) => ['.ts', '.mjs', '.js'].includes(extname(path)))
  .reduce((total, path) => total + inspect(path).lines, 0);
const agents = inspect(join(root, 'AGENTS.md'));
const violations = [...sourceFiles, agents].flatMap(({ path, lines }) => {
  const file = projectPath(path), limit = sourceLineLimit(file);
  return limit !== undefined && lines > limit ? [`${file}: ${lines} строк, превышен лимит ${limit}`] : [];
});
const readmes = sourceFiles.filter(({ path }) => basename(path) === 'README.md');
const docs = sourceFiles.filter(({ path }) => path.endsWith('.md') && basename(path) !== 'README.md');
const biggestDocs = docs.toSorted((a, b) => b.bytes - a.bytes || projectPath(a.path).localeCompare(projectPath(b.path))).slice(0, 5);
const over300 = codeFiles.filter(({ lines }) => lines > LINE_LIMITS.code).length;
const over200 = codeFiles.filter(({ lines }) => lines > CODE_LINE_GOAL).length;

const report = [
  '# Health',
  '',
  'Статический отчёт: тесты и сборка не запускаются.',
  '',
  '## Топ-10 самых больших файлов в src/',
  '',
  '| Файл | Строк |',
  '| --- | ---: |',
  ...sourceFiles
    .toSorted((a, b) => b.lines - a.lines || projectPath(a.path).localeCompare(projectPath(b.path)))
    .slice(0, 10)
    .map(({ path, lines }) => `| ${projectPath(path)} | ${lines} |`),
  '',
  '## Ограничения на размер',
  '',
  `- Код >${LINE_LIMITS.code} строк: **${over300}** (должно быть 0).`,
  `- Код >целевых ${CODE_LINE_GOAL} строк: **${over200}** (ориентир для чистки, не ошибка).`,
  `- README зон ≤${LINE_LIMITS.readme}, docs ≤${LINE_LIMITS.docs}, AGENTS ≤${LINE_LIMITS.agents} строк.`,
  ...violations.map((message) => `- ⚠️ ${message}`),
  ...(violations.length ? [] : ['- Жёсткие лимиты соблюдены.']),
  '',
  '## Строки кода по зонам',
  '',
  '| Зона | Строк |',
  '| --- | ---: |',
  ...zones.map((zone) => {
    const lines = codeFiles
      .filter(({ path }) => relative(sourceRoot, path).split(sep)[0] === zone)
      .reduce((total, file) => total + file.lines, 0);
    return `| ${zone} | ${lines} |`;
  }),
  `| **Итого src/** | **${codeFiles.reduce((total, file) => total + file.lines, 0)}** |`,
  '',
  `Строк в tests/ (TS/JS/MJS): **${testLines}**`,
  '',
  '## AGENTS и README зон',
  '',
  '| Файл | Строк | Байт UTF-8 |',
  '| --- | ---: | ---: |',
  ...[agents, ...readmes].map(({ path, lines, bytes }) => `| ${projectPath(path)} | ${lines} | ${bytes} |`),
  '',
  '## Топ-5 документов по объёму контекста',
  '',
  '| Файл | Строк | Байт UTF-8 |',
  '| --- | ---: | ---: |',
  ...biggestDocs.map(({ path, lines, bytes }) => `| ${projectPath(path)} | ${lines} | ${bytes} |`),
  '',
  'Байты — размер текста, не точное число токенов модели.',
  '',
  '## Тесты',
  '',
  'Не запускались. Полный набор и хеш-регрессия бота — отдельный `npm test` (цель ≤45 с, предел 60 с).',
];

console.log(report.join('\n'));
if (violations.length) process.exitCode = 1;
