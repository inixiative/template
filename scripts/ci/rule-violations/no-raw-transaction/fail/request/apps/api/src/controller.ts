const client = c.get('db');
await client['raw'].user.findMany();
