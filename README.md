# DeliveryApp

Aplicación de domicilios con backend Node.js + Express + SQLite (`backend/`) y frontend Vue 3 + Vite + Pinia (`frontend/`). La API expone autenticación JWT y gestión de pedidos con máquina de estados por rol. El contrato funcional vive en `docs/dominio.md` y `docs/api.md`.

## Ejecución con Docker

1. Copia el archivo de variables de entorno de ejemplo:

   ```bash
   cp .env.example .env
   ```

2. Edita `.env` y define, como mínimo:
   - `JWT_SECRET`: secreto de firma con **al menos 32 caracteres** (por ejemplo, `openssl rand -hex 32`). Si falta o es más corto, el backend no arranca.
   - `CORS_ORIGIN`: origen exacto del frontend, por defecto `http://localhost:8080`.

3. Levanta el stack (compila ambas imágenes y arranca los contenedores en segundo plano):

   ```bash
   docker compose up -d --build
   ```

4. Verifica que el servicio esté sano accediendo a `http://localhost:8080/api/health` (el frontend Nginx hace proxy de `/api` hacia el backend) o con:

   ```bash
   curl http://localhost:8080/api/health
   ```

5. Detén el stack cuando termines:

   ```bash
   docker compose down
   ```

   Añade `-v` si además quieres eliminar el volumen `delivery_data` con la base SQLite.

## Calidad, Seguridad y Operaciones

Documentación de referencia:
- [`docs/qa-plan.md`](docs/qa-plan.md): estrategia de pruebas, pirámide y inventario de suites.
- [`docs/security-plan.md`](docs/security-plan.md): modelo de amenazas, superficie de ataque y mitigaciones.
- [`docs/operaciones.md`](docs/operaciones.md): topología, variables de entorno, despliegue, respaldos y runbook.

Comandos de verificación:

```bash
# Tests del backend (Vitest + Supertest)
cd backend && npm test

# Tests del frontend (Vitest + jsdom)
cd frontend && npm test

# Auditoría de dependencias (falla ante vulnerabilidades altas o críticas)
npm audit --audit-level=high
```

## Integración y Entrega Continua (CI/CD)

El pipeline vive en [`.github/workflows/ci.yml`](.github/workflows/ci.yml) y se ejecuta en cada push y pull request hacia `main`. Tiene 4 jobs:

- `backend-tests`: instala dependencias y corre la suite del backend.
- `frontend-tests`: corre la suite del frontend y valida `npm run build`.
- `security-gate`: ejecuta `npm audit --audit-level=high` en backend y frontend, y bloquea archivos sensibles (`.env`, `*.db*`) versionados.
- `docker-build`: construye (y publica en GHCR al hacer push a `main`) las imágenes del backend y del frontend, solo si los 3 jobs anteriores pasan.
