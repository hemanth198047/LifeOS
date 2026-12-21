import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// One id per build. The app compares it with /version.json on the server to tell people a new version is ready.
const BUILD_ID = process.env.BUILD_ID || new Date().toISOString();
const versionFile = (): Plugin => ({ name: 'version-file', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID }) }); } });

export default defineConfig({
  plugins: [react(), versionFile()],
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  server: { port: 5173, proxy: { '/api': 'http://localhost:8080' } },
});
