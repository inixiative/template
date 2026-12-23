export const exampleCreateController = (c: { json: (v: unknown) => Response }) =>
  c.json({ ok: true });
