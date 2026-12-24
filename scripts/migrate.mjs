// Creates or updates the tables. Usage: npm run db:migrate
import "dotenv/config";
import { connect, migrate } from "../src/db.ts";

const pool = connect();
const applied = await migrate(pool);
console.log(applied.length ? `Applied: ${applied.join(", ")}` : "Nothing to do. The tables are up to date.");
await pool.end();
