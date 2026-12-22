import { resolve } from 'node:path';

export const serveBuiltApp = (app: string) => {
  const dist = resolve(import.meta.dir, '../../apps', app, 'dist');
  return Bun.serve({
    port: 0,
    fetch: async (request) => {
      const { pathname } = new URL(request.url);
      if (!pathname.startsWith('/assets/')) return new Response(Bun.file(`${dist}/index.html`));
      const asset = Bun.file(`${dist}${pathname}`);
      return (await asset.exists()) ? new Response(asset) : new Response(null, { status: 404 });
    },
  });
};
