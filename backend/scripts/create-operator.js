import { readFileSync } from 'node:fs';
import { runMigrations } from '../src/db/migrations.js';
import { AuthError, provisionOperator } from '../src/services/authService.js';

const EXIT_FAILURE = 1;
const [, , name, email] = process.argv;

if (!name || !email || process.stdin.isTTY) {
  console.error('Indica nombre y correo como argumentos y pasa la contraseña por entrada estándar.');
  process.exitCode = EXIT_FAILURE;
} else {
  try {
    const password = readFileSync(process.stdin.fd, 'utf8');
    runMigrations();
    const operator = provisionOperator({ name, email, password });
    console.log(`Operador creado con id ${operator.id}`);
  } catch (error) {
    console.error(error instanceof AuthError ? error.message : 'No se pudo crear el operador');
    process.exitCode = EXIT_FAILURE;
  }
}
