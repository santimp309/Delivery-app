import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import dotenv from 'dotenv';

dotenv.config();

const DEFAULT_DB_PATH = 'delivery.db';
const BACKUP_DIRECTORY = 'backups';

function buildBackupPath(resolvedDbPath) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDirectory = path.join(path.dirname(resolvedDbPath), BACKUP_DIRECTORY);

  fs.mkdirSync(backupDirectory, { recursive: true });

  return path.join(backupDirectory, `delivery-${timestamp}.db`);
}

async function createBackup() {
  const resolvedDbPath = path.resolve(process.env.DB_PATH || DEFAULT_DB_PATH);

  if (!fs.existsSync(resolvedDbPath)) {
    throw new Error(`No existe la base de datos en ${resolvedDbPath}`);
  }

  const backupPath = buildBackupPath(resolvedDbPath);
  const database = new Database(resolvedDbPath);

  try {
    await database.backup(backupPath);
  } finally {
    database.close();
  }

  console.log(`Respaldo creado: ${backupPath}`);
}

createBackup().catch((error) => {
  console.error(`Error al respaldar la base de datos: ${error.message}`);
  process.exitCode = 1;
});
