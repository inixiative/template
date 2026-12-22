import { makeController } from '#/lib/utils/makeController';
import { exampleCreateRoute } from '#/modules/example/routes/exampleCreate';

export default (c: { json: (v: unknown) => Response }) => c.json({ ok: true });

export const exampleCreateController = makeController(exampleCreateRoute, (_c, respond) =>
  respond.created({ id: '1' }),
);
