import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { afterEach, expect, test } from 'vitest';

const root = fileURLToPath(new URL('../../', import.meta.url));
const directories = [];
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }); });

function put(directory, file, lines) {
  const path = join(directory, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, 'x\n'.repeat(lines));
}

function fixture() {
  const directory = mkdtempSync(join(tmpdir(), 'voidbreakers health '));
  directories.push(directory);
  mkdirSync(join(directory, 'scripts'));
  for (const file of ['health.mjs', 'ctx.mjs', 'source-limits.mjs']) {
    copyFileSync(join(root, 'scripts', file), join(directory, 'scripts', file));
  }
  put(directory, 'AGENTS.md', 1);
  put(directory, 'src/ui/README.md', 1);
  put(directory, 'src/ui/docs/nested/example.md', 1);
  put(directory, 'src/ui/example.ts', 1);
  put(directory, 'tests/example.ts', 1);
  return directory;
}

function run(directory, script) {
  const result = spawnSync(process.execPath, [join(directory, 'scripts', script)],
    { cwd: tmpdir(), encoding: 'utf8', timeout: 5000 });
  expect(result.error).toBeUndefined();
  return { status: result.status, output: result.stdout + result.stderr };
}

test('health runs without dependencies and explicitly does not claim test results', () => {
  const directory = fixture();
  expect(existsSync(join(directory, 'node_modules'))).toBe(false);
  const result = run(directory, 'health.mjs');
  expect(result.status).toBe(0);
  expect(result.output).toContain('тесты и сборка не запускаются');
  expect(result.output).toContain('Полный набор и хеш-регрессия бота — отдельный `npm test`');
  expect(result.output).toContain('Байт UTF-8');
  expect(result.output).not.toContain('успешно:');
});

test('health and ctx accept exact limits, including nested docs and a repository path containing spaces', () => {
  const directory = fixture();
  for (const [file, lines] of [['AGENTS.md', 60], ['src/ui/README.md', 60],
    ['src/ui/docs/nested/example.md', 80], ['src/ui/example.ts', 300]]) put(directory, file, lines);
  for (const script of ['health.mjs', 'ctx.mjs']) expect(run(directory, script).status).toBe(0);
});

test.each([
  ['AGENTS.md', 60], ['src/ui/README.md', 60],
  ['src/ui/docs/nested/example.md', 80], ['src/ui/example.ts', 300],
])('health and ctx both reject %s one line over %i', (file, limit) => {
  const directory = fixture();
  put(directory, file, limit + 1);
  for (const script of ['health.mjs', 'ctx.mjs']) {
    const result = run(directory, script);
    expect(result.status).toBe(1);
    expect(result.output).toContain(`${file}: ${limit + 1} строк, превышен лимит ${limit}`);
  }
});

test('a file above the 200-line goal is reported without failing either command', () => {
  const directory = fixture();
  put(directory, 'src/ui/example.ts', 201);
  const report = run(directory, 'health.mjs');
  expect(report.status).toBe(0);
  expect(report.output).toContain('Код >целевых 200 строк: **1**');
  expect(run(directory, 'ctx.mjs').status).toBe(0);
});
