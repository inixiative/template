/**
 * @atlas
 * @kind config
 */
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { nodePolyfills } from 'vite-plugin-node-polyfills';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [
    tailwindcss(),
    tsconfigPaths(),
    nodePolyfills({ globals: { Buffer: true, process: true } }),
  ],
  resolve: { dedupe: ['react', 'react-dom', '@tanstack/react-query'] },
  // why: Ladle aliases both inactive addons to an empty module. Late optimization reloads the first story.
  optimizeDeps: { exclude: ['axe-core', 'msw/browser'] },
  server: { open: false, strictPort: true },
});
