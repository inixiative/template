import { makeController } from '#/lib/utils/makeController';
import { exampleCreateRoute } from '#/modules/example/routes/exampleCreate';

export default makeController(exampleCreateRoute, (_c, respond) => respond.created({ id: '1' }));
