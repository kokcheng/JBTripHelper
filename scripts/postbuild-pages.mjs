import { copyFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const distDir = resolve(process.cwd(), 'dist');
const indexFile = resolve(distDir, 'index.html');
const fallbackFile = resolve(distDir, '404.html');

if (!existsSync(indexFile)) {
  console.error('postbuild-pages: dist/index.html not found; skipping 404.html fallback.');
  process.exit(1);
}

copyFileSync(indexFile, fallbackFile);
console.log('postbuild-pages: copied dist/index.html -> dist/404.html for GitHub Pages SPA fallback.');
