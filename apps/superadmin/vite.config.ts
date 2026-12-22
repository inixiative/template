/**
 * @atlas
 * @kind config
 * @partOf superadmin
 */
import tailwindcss from '@tailwindcss/vite';
import { TanStackRouterVite } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { nodePolyfills } from 'vite-plugin-node-polyfills';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [
    TanStackRouterVite({
      routesDirectory: './app/routes',
      generatedRouteTree: './app/routeTree.gen.ts',
      autoCodeSplitting: true,
    }),
    react(),
    tailwindcss(),
    tsconfigPaths(),
    nodePolyfills({
      // Enable polyfills for Buffer and other Node.js APIs used by better-auth
      globals: {
        Buffer: true,
        process: true,
      },
    }),
  ],
  clearScreen: false,
  server: {
    port: Number(new URL(process.env.VITE_SUPERADMIN_URL ?? 'http://localhost:3002').port),
    watch: {
      ignored: ['**/routeTree.gen.ts'],
    },
  },
});
