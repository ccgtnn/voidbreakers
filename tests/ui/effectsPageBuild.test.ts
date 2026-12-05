import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'vite';
import { expect, it } from 'vitest';

it('builds separate HTML entries with valid base paths and keeps scenes out of the game graph', async () => {
  const result = await build({ logLevel: 'silent', build: { write: false },
    define: { 'import.meta.env.DEV': false, 'import.meta.env.PROD': true } });
  if (Array.isArray(result) || !('output' in result)) throw new Error('Expected a single build');
  const output = result.output;
  const chunks = output.filter(entry => entry.type === 'chunk');
  function reachable(file: string, visited = new Set<string>()): Set<string> {
    if (visited.has(file)) return visited;
    visited.add(file);
    const chunk = chunks.find(entry => entry.fileName === file)!;
    for (const dependency of [...chunk.imports, ...chunk.dynamicImports]) reachable(dependency, visited);
    return visited;
  }
  function modules(file: string) {
    return [...reachable(file)].flatMap(name => Object.keys(chunks.find(c => c.fileName === name)!.modules));
  }
  for (const page of ['index.html', 'effects.html', 'priest-discharge.html']) {
    const html = output.find(entry => entry.type === 'asset' && entry.fileName === page);
    if (!html || html.type !== 'asset') throw new Error(`Missing ${page}`);
    const text = String(html.source);
    const urls = [...text.matchAll(/\b(?:src|href)="([^"]+)"/g)].map(m => m[1]!);
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) {
      expect(url).toMatch(/^\/voidbreakers\//);
      const file = url.slice('/voidbreakers/'.length);
      expect(output.some(entry => entry.fileName === file) || existsSync(resolve('public', file))).toBe(true);
    }
    const script = /<script[^>]+src="\/voidbreakers\/([^"]+)"/.exec(text)![1]!;
    const entries = modules(script);
    if (page !== 'priest-discharge.html') expect(entries.filter(path => path.includes('/ui/studies/'))).toEqual([]);
    if (page === 'priest-discharge.html') {
      expect(entries.some(path => path.endsWith('/studies/discharge/main.ts'))).toBe(true);
      expect(entries.filter(path => /\/(?:ui\/game|ui\/sandbox|engine|effects|ai|content)\//.test(path))).toEqual([]);
    } else if (page === 'index.html') expect(entries.filter(path => path.includes('/ui/sandbox/'))).toEqual([]);
    else {
      expect(entries.some(path => path.endsWith('/sandbox/EffectsPage.vue'))).toBe(true);
      for (const scene of ['projectile', 'halfWave', 'fullWave', 'armor', 'shieldFreeze', 'deaths', 'priestProjectile']) {
        expect(entries.some(path => path.endsWith(`/sandbox/scenes/${scene}.ts`))).toBe(true);
      }
    }
    // Also validate imported chunks and emitted CSS, not only the HTML's direct links.
    for (const file of reachable(script)) {
      const chunk = chunks.find(entry => entry.fileName === file)!;
      for (const css of chunk.viteMetadata?.importedCss ?? []) {
        expect(output.some(entry => entry.fileName === css)).toBe(true);
      }
    }
  }
}, 15_000);
