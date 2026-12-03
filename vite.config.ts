import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: process.env.ELECTRON_BUILD === 'true' ? './' : '/',
    plugins: [
      {
        name: 'inline-stockfish-wasm',
        enforce: 'pre',
        resolveId(source: string) {
          if (source === 'stockfish/bin/stockfish-19-lite-single.wasm?inline') {
            return '\0virtual:stockfish-19-lite-single-wasm-inline';
          }
          return null;
        },
        load(id: string) {
          if (id === '\0virtual:stockfish-19-lite-single-wasm-inline') {
            const wasmPath = path.resolve(
              import.meta.dirname,
              'node_modules/stockfish/bin/stockfish-19-lite-single.wasm',
            );
            const base64 = fs.readFileSync(wasmPath).toString('base64');
            return `export default "data:application/wasm;base64,${base64}";`;
          }
          return null;
        },
      },
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
