const rows = db.$queryRaw`SELECT MAX(position) FROM "List"`;
