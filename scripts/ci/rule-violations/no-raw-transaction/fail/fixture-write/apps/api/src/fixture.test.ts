import { db } from '@template/db';

await db.raw.emailComponent.create({ data: { slug: 'example' } });
