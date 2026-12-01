import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

let totalFiles = 0;
let totalLines = 0;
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
      const lines = text === '' ? 0 : text.split('\n').length - Number(text.endsWith('\n'));
      totalFiles += 1;
      totalLines += lines;
      console.log(`${prefix}${branch}${entry.name} (${lines} строк)`);
    }
  });
}
console.log('src/');
walk(new URL('../src', import.meta.url).pathname);
console.log(`Итого: ${totalFiles} файлов, ${totalLines} строк`);
