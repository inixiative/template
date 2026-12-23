import { makeController } from '#/lib/utils/makeController';
import { otherRoute } from '#/modules/example/routes/other';

export const exampleCreateController = makeController(otherRoute, (_c, respond) =>
  respond.created({ id: '1' }),
);
