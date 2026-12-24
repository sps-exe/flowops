import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Tells the service worker which files make up this version, so the whole app opens without internet.
const offlineFiles = (out) => ({
  name: 'offline-files',
  apply: 'build',
  closeBundle() {
    const files = readdirSync(out, { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile() && !/\.woff$|sw\.js$/.test(f.name))
      .map((f) => join(f.parentPath, f.name).replaceAll('\\', '/').slice(out.length));
    const hash = createHash('sha256');
    for (const file of files) hash.update(file).update(readFileSync(`${out}${file}`));
    const list = files.map((file) => (file === '/index.html' ? '/' : file));
    const worker = readFileSync(`${out}/sw.js`, 'utf8')
      .replace("'dev'", `'${hash.digest('hex').slice(0, 12)}'`)
      .replace('FILES = []', `FILES = ${JSON.stringify(list)}`);
    writeFileSync(`${out}/sw.js`, worker);
  },
});

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));

// `--mode mock` builds the app with a pretend Firebase, for the browser tests of accounts.
const mockCloud = () => ({
  name: 'mock-cloud',
  enforce: 'pre',
  resolveId: (source) => (source.endsWith('/cloudShop.js') ? resolve('tests/browser/mockCloud.js') : null),
});

export default defineConfig(({ mode }) => ({
  plugins: [react(), offlineFiles(mode === 'mock' ? 'dist-mock' : 'dist'), mode === 'mock' && mockCloud()],
  define: {
    __VERSION__: JSON.stringify(version),
    ...(mode === 'mock' && Object.fromEntries(['API_KEY', 'PROJECT_ID', 'APP_ID'].map((k) => [`import.meta.env.VITE_FIREBASE_${k}`, '"mock"']))),
  },
  build: { outDir: mode === 'mock' ? 'dist-mock' : 'dist' },
}));
