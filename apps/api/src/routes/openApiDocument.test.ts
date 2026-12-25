import { describe, expect, it, spyOn } from 'bun:test';
import { app, openApiDocumentJson } from '#/app';

describe('GET /openapi/docs', () => {
  it('serves the built document without building it again', async () => {
    const document = openApiDocumentJson();
    const build = spyOn(app, 'getOpenAPI31Document');
    try {
      const response = await app.request('/openapi/docs');

      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toContain('application/json');
      expect(await response.text()).toBe(document);
      expect(build).not.toHaveBeenCalled();
    } finally {
      build.mockRestore();
    }
  });
});
