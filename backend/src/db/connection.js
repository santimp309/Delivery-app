import Database from 'better-sqlite3';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

if (process.env.NODE_ENV !== 'test') {
  dotenv.config();
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DB_FILENAME = 'delivery.db';
const DEFAULT_DB_PATH = path.resolve(__dirname, '../../', DEFAULT_DB_FILENAME);

export function getEffectiveDbPath(customPath) {
  const isTestEnvironment = process.env.NODE_ENV === 'test';
  const isMemoryRequested = customPath === ':memory:' || process.env.DB_PATH === ':memory:';

  if (isTestEnvironment || isMemoryRequested) {
    return ':memory:';
  }

  if (customPath) {
    return path.isAbsolute(customPath) ? customPath : path.resolve(process.cwd(), customPath);
  }

  if (process.env.DB_PATH) {
    return path.isAbsolute(process.env.DB_PATH)
      ? process.env.DB_PATH
      : path.resolve(process.cwd(), process.env.DB_PATH);
  }

  return DEFAULT_DB_PATH;
}

export function createConnection(dbPath) {
  const targetPath = getEffectiveDbPath(dbPath);
  const isMemoryDatabase = targetPath === ':memory:';

  const database = new Database(targetPath);

  database.pragma('foreign_keys = ON');

  if (!isMemoryDatabase) {
    database.pragma('journal_mode = WAL');
  }

  return database;
}

export const db = createConnection();
