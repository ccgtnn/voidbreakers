import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const publicDir = resolve('public');
const manifest = JSON.parse(readFileSync(resolve(publicDir, 'manifest.webmanifest'), 'utf8'));

it('provides an installable manifest with base-relative URLs and real PNG icons', () => {
  expect(manifest).toMatchObject({
    name: 'VoidBreakers', short_name: 'VoidBreakers', lang: 'ru',
    start_url: './', scope: './', display: 'fullscreen', orientation: 'landscape',
  });
  const styles = readFileSync(resolve('src/ui/styles/vars.css'), 'utf8');
  const background = styles.match(/--outer-background:\s*(#[\da-f]+);/i)![1];
  expect(manifest.background_color).toBe(background);
  expect(manifest.theme_color).toBe(background);
  expect(manifest.icons).toEqual(expect.arrayContaining([
    expect.objectContaining({ sizes: '192x192', type: 'image/png' }),
    expect.objectContaining({ sizes: '512x512', type: 'image/png' }),
    expect.objectContaining({ sizes: '512x512', purpose: 'maskable' }),
  ]));
  for (const icon of [...manifest.icons, { src: './icons/apple-touch-icon.png', sizes: '180x180' }]) {
    expect(icon.src).toMatch(/^\.\//);
    const png = readFileSync(resolve(publicDir, icon.src));
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(icon.sizes);
  }
});
