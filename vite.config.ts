import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { crx } from '@crxjs/vite-plugin';
import manifest from './src/manifest.json';
import path from 'path';
import fs from 'fs';

function browserCompat(): Plugin {
  return {
    name: 'browser-compat',
    apply: 'build',
    closeBundle() {
      const target = (process.env.BROWSER || 'firefox').toLowerCase();
      const distManifestPath = path.resolve(__dirname, 'dist/manifest.json');
      if (fs.existsSync(distManifestPath)) {
        try {
          const raw = fs.readFileSync(distManifestPath, 'utf-8');
          const distManifest = JSON.parse(raw);

          if (distManifest.background) {
            const sw = distManifest.background.service_worker || 'service-worker-loader.js';

            if (target === 'firefox') {
              // Firefox MV3 uses background.scripts, not service_worker
              distManifest.background.scripts = [sw];
              delete distManifest.background.service_worker;
            } else {
              // Chrome MV3 uses service_worker, not scripts
              distManifest.background.service_worker = sw;
              delete distManifest.background.scripts;
            }
          }

          // Ensure browser_specific_settings is retained for Firefox
          if (target === 'firefox' && (manifest as any).browser_specific_settings) {
            distManifest.browser_specific_settings = (manifest as any).browser_specific_settings;
          } else if (target === 'chrome') {
            // Chrome doesn't recognize browser_specific_settings
            delete distManifest.browser_specific_settings;
          }

          fs.writeFileSync(distManifestPath, JSON.stringify(distManifest, null, 2), 'utf-8');
          console.log(`[browser-compat] Manifest adjusted for ${target}.`);
        } catch (err) {
          console.error('[browser-compat] Failed to update manifest:', err);
        }
      }
    }
  };
}

export default defineConfig({
  plugins: [
    react(),
    crx({ manifest: manifest as any }),
    browserCompat()
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src')
    }
  },
  build: {
    emptyOutDir: true,
    outDir: 'dist',
    sourcemap: process.env.NODE_ENV !== 'production'
  }
});

