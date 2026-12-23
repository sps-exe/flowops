import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Tells the service worker which files make up this version, so the whole app opens without internet.
const offlineFiles = () => ({
  name: 'offline-files',
  apply: 'build',
  closeBundle() {
    const files = readdirSync('dist', { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile() && !/\.woff$|sw\.js$/.test(f.name))
      .map((f) => join(f.parentPath, f.name).replaceAll('\\', '/').replace(/^dist/, ''));
    const hash = createHash('sha256');
    for (const file of files) hash.update(file).update(readFileSync(`dist${file}`));
    const list = files.map((file) => (file === '/index.html' ? '/' : file));
    const worker = readFileSync('dist/sw.js', 'utf8')
      .replace("'dev'", `'${hash.digest('hex').slice(0, 12)}'`)
      .replace('FILES = []', `FILES = ${JSON.stringify(list)}`);
    writeFileSync('dist/sw.js', worker);
  },
});

export default defineConfig({ plugins: [react(), offlineFiles()] });
