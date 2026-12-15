import app from './app.js';
import { db } from './db/connection.js';
import { runMigrations } from './db/migrations.js';

const DEFAULT_PORT = 3000;
const port = Number(process.env.PORT) || DEFAULT_PORT;

runMigrations(db);

app.listen(port, () => {
  console.log(`DeliveryApp backend escuchando en el puerto ${port}`);
});
