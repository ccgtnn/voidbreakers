import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const srcDirectory = new URL('../src', import.meta.url).pathname;
const violations = [];
let totalFiles = 0;
let totalLines = 0;

function countLines(text) {
  return text === '' ? 0 : text.split('\n').length - Number(text.endsWith('\n'));
}

function checkLimit(file, lines, limit) {
  if (lines > limit) {
    violations.push(`${file}: ${lines} строк, превышен лимит ${limit}`);
  }
}

function walk(directory, prefix = '') {
  const entries = readdirSync(directory, { withFileTypes: true })
    .sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name));
  entries.forEach((entry, index) => {
    const last = index === entries.length - 1;
    const path = join(directory, entry.name);
    const branch = last ? '└── ' : '├── ';
    if (entry.isDirectory()) {
      console.log(`${prefix}${branch}${entry.name}/`);
      walk(path, prefix + (last ? '    ' : '│   '));
    } else {
      const text = readFileSync(path, 'utf8');
      const lines = countLines(text);
      const relativePath = relative(srcDirectory, path).replaceAll('\\', '/');
      const displayPath = `src/${relativePath}`;
      totalFiles += 1;
      totalLines += lines;
      console.log(`${prefix}${branch}${entry.name} (${lines} строк)`);
      if (/^[^/]+\/README\.md$/.test(relativePath)) checkLimit(displayPath, lines, 60);
      if (/^[^/]+\/docs\/[^/]+\.md$/.test(relativePath)) checkLimit(displayPath, lines, 80);
      if (/\.(ts|vue|css)$/.test(relativePath)) checkLimit(displayPath, lines, 300);
    }
  });
}

console.log('src/');
walk(srcDirectory);
console.log(`Итого: ${totalFiles} файлов, ${totalLines} строк`);
checkLimit('AGENTS.md', countLines(readFileSync(new URL('../AGENTS.md', import.meta.url), 'utf8')), 60);

if (violations.length > 0) {
  console.error('\nПредупреждения о размерах файлов:');
  violations.forEach((violation) => console.error(`Предупреждение: ${violation}.`));
  process.exitCode = 1;
}
