import app from './app.js';
import { db } from './db/connection.js';
import { runMigrations } from './db/migrations.js';
import { assertValidJwtSecret } from './utils/envValidators.js';

const DEFAULT_PORT = 3000;
const EXIT_FAILURE = 1;
const port = Number(process.env.PORT) || DEFAULT_PORT;

try {
  assertValidJwtSecret();
} catch (error) {
  console.error(`Configuración inválida: ${error.message}`);
  process.exit(EXIT_FAILURE);
}

runMigrations(db);

app.listen(port, () => {
  console.log(`DeliveryApp backend escuchando en el puerto ${port}`);
});
