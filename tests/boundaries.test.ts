import { readdirSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import ts from 'typescript';
import { expect, test } from 'vitest';

const root = resolve('src');
const allowed: Record<string, readonly string[]> = {
  shared: [],
  content: ['shared', 'effects'],
  effects: ['shared'],
  engine: ['shared', 'effects'],
  ai: ['shared', 'engine'],
  meta: ['shared', 'content'],
  ui: ['shared', 'content', 'effects', 'engine', 'ai', 'meta'],
};

function filesIn(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    return entry.isDirectory() ? filesIn(path) : [path];
  });
}

function importsIn(file: string, text: string): string[] {
  const imports: string[] = [];
  const scripts = file.endsWith('.vue')
    ? [...text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((match) => match[1]!)
    : [text];
  for (const script of scripts) {
    const source = ts.createSourceFile(file, script, ts.ScriptTarget.Latest, true);
    function visit(node: ts.Node): void {
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
        if (ts.isStringLiteral(node.moduleSpecifier)) imports.push(node.moduleSpecifier.text);
      }
      if (ts.isCallExpression(node) &&
          (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.getText(source) === 'require')) {
        const argument = node.arguments[0];
        if (!argument || !ts.isStringLiteralLike(argument)) {
          throw new Error(`${file}: imports must use literal paths`);
        }
        imports.push(argument.text);
      }
      if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) &&
          ts.isStringLiteral(node.argument.literal)) imports.push(node.argument.literal.text);
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  for (const match of text.matchAll(/(?:@import\s+|\bsrc\s*=\s*)['"]([^'"]+)['"]/g)) {
    imports.push(match[1]!);
  }
  return imports;
}

function violations(file: string, text: string): string[] {
  const errors: string[] = [];
  const path = relative(root, file).split(sep);
  const zone = path[0]!;
  const lines = text ? text.split('\n').length - Number(text.endsWith('\n')) : 0;
  if (lines > 300) errors.push(`${file}: ${lines} lines exceeds 300`);
  if (/console\s*(?:\.\s*log|\[\s*['"]log['"]\s*\])|\bdebugger\b|!\s*important\b/.test(text)) {
    errors.push(`${file}: forbidden debug statement or CSS priority`);
  }
  if (path.length > 1 && !Object.hasOwn(allowed, zone)) errors.push(`${file}: unknown zone`);
  if (!/\.(?:ts|vue|css)$/.test(file)) return errors;
  for (const specifier of importsIn(file, text)) {
    if (!specifier.startsWith('.')) {
      const allowsVue = zone === 'ui' || path.join('/') === 'main.ts';
      if (specifier !== 'vue' || !allowsVue) errors.push(`${file}: unsupported import ${specifier}`);
      continue;
    }
    const target = relative(root, resolve(dirname(file), specifier)).split(sep);
    const targetZone = target[0]!;
    if (zone === targetZone && Object.hasOwn(allowed, zone)) continue;
    const permitted = allowed[zone] ?? (path.join('/') === 'main.ts' ? ['ui'] : []);
    if (!permitted.includes(targetZone)) errors.push(`${file}: forbidden zone ${targetZone}`);
    if (target.length !== 2 || !['index', 'index.ts'].includes(target[1]!)) {
      errors.push(`${file}: cross-zone import must use index.ts (${specifier})`);
    }
  }
  return errors;
}

test('source files respect zone dependencies, public entries and hygiene', () => {
  const errors = filesIn(root).flatMap((file) => violations(file, readFileSync(file, 'utf8')));
  expect(errors).toEqual([]);
});

test('boundary guard rejects forbidden dependencies and private imports', () => {
  expect(violations(resolve(root, 'engine/check.ts'), "import 'vue';")).not.toEqual([]);
  expect(violations(resolve(root, 'ui/check.ts'), "import 'vue';")).toEqual([]);
  expect(violations(resolve(root, 'main.ts'), "import 'vue';")).toEqual([]);
  expect(violations(resolve(root, 'shared/check.ts'), "import '../engine/index';")).not.toEqual([]);
  expect(violations(resolve(root, 'ai/check.ts'), "export * from '../engine/private';")).not.toEqual([]);
  expect(violations(resolve(root, 'ai/check.ts'), "const load = () => import('../content/index');")).not.toEqual([]);
  expect(violations(resolve(root, 'ui/check.ts'), "import '../engine/index';")).toEqual([]);
  expect(violations(resolve(root, 'ui/check.ts'), '\n'.repeat(301))).not.toEqual([]);
  for (const text of ['console.log(1)', 'debugger', 'a { color: red !important; }']) {
    expect(violations(resolve(root, 'ui/check.ts'), text)).not.toEqual([]);
  }
});
