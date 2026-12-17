import { execFileSync } from 'node:child_process';
import { basename } from 'node:path';

const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0');
const database = /\.(?:db|sqlite|sqlite3)(?:$|[-.])/i;
const isSensitive = (path) => {
  const name = basename(path);
  const isEnvironment = /^\.env(?:$|\.)/i.test(name) && name !== '.env.example';
  return isEnvironment || database.test(name);
};

const blocked = tracked.filter(isSensitive);
if (blocked.length) {
  console.error('Archivos sensibles en el índice de Git', JSON.stringify(blocked));
  process.exitCode = 1;
} else {
  console.log('Sin .env reales ni bases SQLite versionadas.');
}
