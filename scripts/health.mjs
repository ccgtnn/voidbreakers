import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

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

function countLines(path) {
  const text = readFileSync(path, 'utf8');
  return text === '' ? 0 : text.split('\n').length - Number(text.endsWith('\n'));
}

function projectPath(path) {
  return relative(root, path).split(sep).join('/');
}

function formatDuration(milliseconds) {
  return milliseconds < 1000
    ? `${milliseconds.toFixed(0)} мс`
    : `${(milliseconds / 1000).toFixed(2)} с`;
}

const sourceFiles = walk(sourceRoot).map((path) => ({ path, lines: countLines(path) }));
const codeFiles = sourceFiles.filter(({ path }) => codeExtensions.has(extname(path)));
const testLines = walk(join(root, 'tests'))
  .filter((path) => extname(path) === '.ts')
  .reduce((total, path) => total + countLines(path), 0);
const over300 = sourceFiles.filter(({ lines }) => lines > 300).length;
const over200 = sourceFiles.filter(({ lines }) => lines > 200).length;
const readmes = sourceFiles.filter(({ path }) => basename(path) === 'README.md');

const report = [
  '# Health',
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
  `- Файлов длиннее 300 строк: **${over300}** (должно быть 0)${over300 > 0 ? ' ⚠️' : ''}`,
  `- Файлов длиннее 200 строк: **${over200}**`,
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
  `Строк в tests/: **${testLines}**`,
  '',
  '## Документация',
  '',
  '| Файл | Строк | Примечание |',
  '| --- | ---: | --- |',
  `| AGENTS.md | ${countLines(join(root, 'AGENTS.md'))} | |`,
  ...readmes.map(({ path, lines }) => (
    `| ${projectPath(path)} | ${lines} | ${lines > 100 ? '⚠️ Длиннее 100 строк' : ''} |`
  )),
  '',
  '## Тесты',
  '',
];

const temporaryDirectory = mkdtempSync(join(tmpdir(), 'voidbreakers-health-'));
const reportPath = join(temporaryDirectory, 'vitest-report.json');
const vitestPath = fileURLToPath(new URL('../node_modules/vitest/vitest.mjs', import.meta.url));
const startedAt = performance.now();
let testStatus;
try {
  const result = spawnSync(
    process.execPath,
    [vitestPath, 'run', '--reporter=json', `--outputFile=${reportPath}`],
    { cwd: root, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 },
  );
  if (result.error) throw result.error;
  testStatus = result.status;
  const testReport = JSON.parse(readFileSync(reportPath, 'utf8'));
  const elapsed = performance.now() - startedAt;
  const slowest = testReport.testResults
    .map((test) => ({
      path: projectPath(test.name),
      duration: Math.max(0, test.endTime - test.startTime),
    }))
    .toSorted((a, b) => b.duration - a.duration || a.path.localeCompare(b.path))
    .slice(0, 10);

  report.push(
    `- Общее время: **${formatDuration(elapsed)}**${elapsed > 60_000 ? ' ⚠️ Дольше 60 с' : ''}`,
    `- Тестов: **${testReport.numTotalTests}** (успешно: ${testReport.numPassedTests}, упало: ${testReport.numFailedTests})`,
    '',
    '### Топ-10 самых медленных тестовых файлов',
    '',
    '| Файл | Время |',
    '| --- | ---: |',
    ...slowest.map(({ path, duration }) => `| ${path} | ${formatDuration(duration)} |`),
  );
} finally {
  rmSync(temporaryDirectory, { recursive: true, force: true });
}

console.log(report.join('\n'));
if (testStatus !== 0) process.exitCode = testStatus ?? 1;
