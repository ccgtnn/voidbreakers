import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const skippedDirectories = new Set(['.git', 'node_modules', 'dist', 'coverage', 'audit']);
const sourceExtensions = new Set(['.ts', '.vue', '.css']);
const includeTests = process.argv.includes('--tests');

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        return skippedDirectories.has(entry.name) ? [] : walk(path);
      }
      return [path];
    });
}

function projectPath(path) {
  return relative(root, path).split(sep).join('/');
}

const readmes = walk(root)
  .filter((path) => basename(path) === 'README.md')
  .map(projectPath)
  .sort();
const sourceFiles = walk(join(root, 'src'))
  .filter((path) => sourceExtensions.has(extname(path)))
  .map(projectPath)
  .sort();
const testFiles = includeTests
  ? walk(join(root, 'tests')).filter((path) => extname(path) === '.ts').map(projectPath).sort()
  : [];
const files = [...new Set(['AGENTS.md', ...readmes, ...sourceFiles, ...testFiles])];
const sections = files.map((path) => {
  const text = readFileSync(join(root, path), 'utf8');
  return `===== ${path} =====\n${text}${text.endsWith('\n') ? '' : '\n'}`;
});
const output = join(root, 'audit', 'bundle.txt');
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, sections.join('\n'), 'utf8');

const size = statSync(output).size / 1024;
console.log(`Собрано файлов: ${files.length}`);
console.log(`Результат: audit/bundle.txt, ${size.toFixed(1)} КБ`);
