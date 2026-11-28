import { openDatabase } from './db.js';
import { seedIfEmpty } from './seed.js';
import { createApp } from './app.js';

const dbPath = process.env.DB_PATH || 'data/app.db';
const port = Number(process.env.PORT || 3000);

const db = openDatabase(dbPath);
if (!process.env.SKIP_SEED) {
  const seeded = seedIfEmpty(db);
  if (seeded) console.log(`Seeded demo data into ${dbPath}.`);
}

const app = createApp({ db, dbPath });

app.listen(port, () => {
  console.log(`Certificate Admin Console listening on http://localhost:${port}`);
  console.log(`  database: ${dbPath}`);
  console.log('  actors:   alice@east.test (East)  |  bob@west.test (West)');
});
