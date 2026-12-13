const take = <T>(row: T): T => row;
const rows = db.raw.user.findMany();
