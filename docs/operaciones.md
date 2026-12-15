# Operaciones — DeliveryApp

Guía operativa para desplegar, verificar, respaldar y revertir DeliveryApp con
Docker Compose.

## 1. Topología

```
Navegador
   │  http://localhost:8080
   ▼
frontend (nginx:alpine, no-root, puerto 8080)
   │  /api/  →  proxy_pass http://backend:3000
   ▼
backend (node:22-slim, no-root, puerto 3000)
   │  better-sqlite3
   ▼
volumen delivery_data  →  /app/data/delivery.db (+ WAL/SHM)
```

| Componente | Imagen | Puerto | Persistencia |
|---|---|---|---|
| `frontend` | `delivery-app-frontend:<tag>` | `8080` publicado (`FRONTEND_PORT`) | Ninguna |
| `backend` | `delivery-app-backend:<tag>` | `3000` solo interno (`expose`) | Volumen `delivery_data` en `/app/data` |

El backend ejecuta las migraciones al arrancar (`docker-entrypoint.sh`) y luego
inicia el servidor. El frontend sirve la SPA y hace de proxy inverso hacia
`backend:3000`, por lo que el navegador habla con un único origen.

## 2. Prerrequisitos

- Docker Engine 24+ o Docker Desktop con Compose v2.
- `curl`, `openssl` y `jq` (opcional, para extraer el token en los smoke tests).
- Shell `bash`: Linux, macOS, WSL o Git Bash. En PowerShell, cambia
  `export VAR=valor` por `$env:VAR = "valor"`.
- Acceso al repositorio y, si el paquete es privado, credenciales de GHCR.

## 3. Variables de entorno

Compose lee `.env` de la raíz del proyecto. `.env.example` sirve de plantilla.

| Variable | Obligatoria | Valor por defecto | Descripción |
|---|---|---|---|
| `JWT_SECRET` | Sí | — | Secreto de firma JWT. Mínimo 32 caracteres. Si falta o es débil, el backend no arranca. |
| `CORS_ORIGIN` | Sí | — | Orígenes permitidos, separados por coma. Usa el origen exacto del frontend (`http://localhost:8080`). |
| `FRONTEND_PORT` | No | `8080` | Puerto del host mapeado al `8080` del contenedor nginx. |
| `IMAGE_TAG` | No | `local` | Etiqueta de las imágenes. En despliegue usa el SHA del commit. |
| `AUTH_RATE_LIMIT_WINDOW_MS` | No | `900000` | Ventana del limitador de autenticación (15 min). |
| `AUTH_RATE_LIMIT_MAX` | No | `10` | Intentos por IP y ventana en `/api/auth/*`. |

Variables fijadas dentro de `docker-compose.yml` (no se configuran en `.env`):

| Variable | Valor | Motivo |
|---|---|---|
| `NODE_ENV` | `production` | Activa el endurecimiento de CORS y la validación del secreto. |
| `PORT` | `3000` | Puerto interno del backend. |
| `DB_PATH` | `/app/data/delivery.db` | Ubicación de SQLite dentro del volumen persistente. |

> `JWT_SECRET` está vacío a propósito en `.env.example`: Compose falla con un
> mensaje claro hasta que se configure un secreto real.

Notas de seguridad:

- Nunca versiones `.env`. `.gitignore` excluye `.env` y `.env.*`, salvo `.env.example`.
- Rotar `JWT_SECRET` invalida todos los tokens emitidos.
- El limitador de autenticación usa memoria del proceso: con varias réplicas cada
  una tendría su propio contador.

## 4. Preparación

```bash
cp .env.example .env
openssl rand -base64 48
# Pega el resultado en JWT_SECRET dentro de .env
chmod 600 .env
docker compose config
```

`docker compose config` expande las variables y valida el YAML. No compartas su
salida: muestra los valores de los secretos.

## 5. Despliegue

### 5.1 Build local desde un commit

```bash
git fetch --all
git checkout <commit>
export IMAGE_TAG=$(git rev-parse HEAD)
docker compose build
docker compose up -d
```

Usa el SHA completo para que la etiqueta coincida con la que publica CI en GHCR.

### 5.2 Despliegue desde GHCR

CI publica `ghcr.io/<owner>/<repo>/backend:<sha>` y
`ghcr.io/<owner>/<repo>/frontend:<sha>` solo en push a `main`.

```bash
export IMAGE_TAG=<sha>
docker login ghcr.io -u <usuario>   # solo si el paquete es privado
docker pull ghcr.io/<owner>/<repo>/backend:$IMAGE_TAG
docker pull ghcr.io/<owner>/<repo>/frontend:$IMAGE_TAG
docker tag ghcr.io/<owner>/<repo>/backend:$IMAGE_TAG delivery-app-backend:$IMAGE_TAG
docker tag ghcr.io/<owner>/<repo>/frontend:$IMAGE_TAG delivery-app-frontend:$IMAGE_TAG
docker compose up -d
```

`docker-compose.yml` referencia las imágenes locales `delivery-app-*:<tag>`; el
retag permite reutilizar lo publicado en GHCR sin cambiar Compose. Si prefieres
hacer pull directo, apunta los campos `image:` a la ruta de GHCR.

### 5.3 Primer arranque y datos

Las tablas se crean automáticamente. La semilla es opcional e idempotente:

```bash
docker compose exec backend npm run seed
```

Crea usuarios de demostración (`ana@example.com` cliente y
`carlos@example.com` operador, ambos con `Password123!`). No la ejecutes en
producción real salvo que vayas a cambiar esas credenciales.

`docker compose down` conserva el volumen. `docker compose down -v` elimina los
datos: úsalo solo si tienes respaldo.

### 5.4 Verificación del estado

```bash
docker compose ps
docker compose logs -f backend
docker compose exec backend id
docker compose exec backend ls -la /app/data
```

Esperado:

- `backend` y `frontend` en estado `running` y `healthy`.
- `id` del backend muestra `uid=1000(node)`.
- `/app/data` pertenece a `node` y contiene `delivery.db` (y `-wal`/`-shm`).

## 6. Smoke tests post-despliegue

Define la URL base y ejecuta los bloques en orden:

```bash
BASE_URL=http://localhost:8080
```

### 6.1 Healthcheck

```bash
curl -fsS "$BASE_URL/api/health"
```

Esperado: `{"status":"ok","database":"connected"}`.

### 6.2 Frontend

```bash
curl -fsSI "$BASE_URL/"
```

Esperado: `HTTP/1.1 200 OK` con `Content-Type: text/html`.

### 6.3 Registro y login

```bash
SMOKE_EMAIL="smoke-$(date +%s)@example.com"

REGISTER_RESPONSE=$(curl -fsS -X POST "$BASE_URL/api/auth/register" \
  -H 'Content-Type: application/json' \
  -d "{\"name\":\"Smoke Test\",\"email\":\"$SMOKE_EMAIL\",\"password\":\"Password123!\"}")

TOKEN=$(printf '%s' "$REGISTER_RESPONSE" | jq -r '.token')

curl -fsS -X POST "$BASE_URL/api/auth/login" \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"$SMOKE_EMAIL\",\"password\":\"Password123!\"}"
```

Esperado: `201` al registrar y `200` al hacer login, ambos con `user` y `token`.

### 6.4 Crear pedido

```bash
curl -fsS -X POST "$BASE_URL/api/orders" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{
    "delivery_address": "Av. Arce 2140, La Paz",
    "notes": "Smoke test",
    "items": [
      { "name": "Hamburguesa Clásica", "quantity": 1, "unit_price": 35 }
    ]
  }'
```

Esperado: `201`, `total_amount` igual a `35` y `status` `pending`.

### 6.5 Listar pedidos

```bash
curl -fsS "$BASE_URL/api/orders" -H "Authorization: Bearer $TOKEN"
```

Esperado: `200` con el pedido recién creado en `orders`.

### 6.6 Verificación visual

Abre `http://localhost:8080` en el navegador y comprueba:

1. La aplicación carga sin errores de red.
2. Registro y login funcionan.
3. Se puede crear un pedido y aparece en la lista con estado `pending`.

| Prueba | Comando | Resultado esperado |
|---|---|---|
| Healthcheck | `curl -fsS $BASE_URL/api/health` | `status: ok`, `database: connected` |
| Frontend | `curl -fsSI $BASE_URL/` | `200`, `text/html` |
| Registro | `POST /api/auth/register` | `201` + `token` |
| Login | `POST /api/auth/login` | `200` + `token` |
| Crear pedido | `POST /api/orders` | `201`, `pending`, total `35` |
| Listar pedidos | `GET /api/orders` | `200` con el pedido |
| Visual | Navegador en `:8080` | Flujo completo sin errores |

## 7. Respaldo y restauración de SQLite

SQLite corre en modo WAL. No copies solo `delivery.db` mientras el backend está
escribiendo: puedes obtener un archivo inconsistente. Usa la API de respaldo o
detén el backend.

### 7.1 Respaldo online (recomendado)

```bash
mkdir -p backups
docker compose exec backend node scripts/backup.js
docker compose exec backend ls -lt /app/data/backups
docker compose cp backend:/app/data/backups/<archivo>.db ./backups/
```

El script usa `database.backup()` de better-sqlite3, que produce una copia
consistente incluso con escrituras concurrentes. Los respaldos quedan en
`/app/data/backups` dentro del volumen; cópialos fuera del host del contenedor y
poda los antiguos.

### 7.2 Respaldo en frío (alternativa)

```bash
docker compose stop backend
docker compose cp backend:/app/data ./backups/data-$(date +%Y%m%d-%H%M%S)
docker compose start backend
```

Copia el directorio completo (base, WAL, SHM y respaldos existentes). Al estar
detenido el backend, el conjunto es consistente.

### 7.3 Retención

- Conserva al menos un respaldo diario y uno previo a cada despliegue.
- Copia los respaldos fuera del servidor (almacenamiento externo o cifrado).
- Verifica periódicamente que un respaldo se puede restaurar.
- No versiones `backups/`: ya está en `.gitignore`.

### 7.4 Restauración

```bash
docker compose stop backend

docker compose cp ./backups/<archivo>.db backend:/app/data/delivery.db

docker compose run --rm --no-deps -u root --entrypoint sh backend -c \
  'rm -f /app/data/delivery.db-wal /app/data/delivery.db-shm && chown node:node /app/data/delivery.db'

docker compose start backend
docker compose logs -f backend
```

Notas:

- El backend debe haber existido al menos una vez para que `docker compose cp`
  tenga un contenedor destino.
- Eliminar `-wal` y `-shm` evita mezclar el WAL viejo con la base restaurada.
- El `chown` es necesario porque la copia puede quedar propiedad de `root`.
- Restaura un respaldo del mismo esquema que la imagen que vas a ejecutar.

### 7.5 Verificación tras restaurar

Repite la sección 6 completa (healthcheck, registro/login, pedido y frontend).

## 8. Rollback

Un despliegue involucra tres capas: código, imagen y datos. Las migraciones son
hacia adelante; una imagen antigua puede no entender un esquema nuevo.

### 8.1 Rollback por tag de imagen

Lista las imágenes disponibles:

```bash
docker images --format '{{.Repository}}:{{.Tag}}' | grep '^delivery-app-'
```

Vuelve al tag anterior:

```bash
export IMAGE_TAG=<sha-anterior>
docker compose up -d --no-build
docker compose ps
```

`--no-build` evita reconstruir accidentalmente. Si la imagen no existe localmente,
púllala de GHCR y retagéala (sección 5.2) o reconstrúyela desde ese commit. Para que
el cambio persista, actualiza `IMAGE_TAG` en `.env`.

### 8.2 Rollback por commit

```bash
git log --oneline -n 15

# Opción recomendada: revertir en main y dejar que CI redespliegue
git revert <commit-malo>

# Opción inmediata: volver a un commit bueno y reconstruir
git checkout <commit-bueno>
export IMAGE_TAG=$(git rev-parse HEAD)
docker compose build
docker compose up -d
```

Prefiere `git revert` para no reescribir la historia. El checkout en detached HEAD
es un parche temporal; vuelve a `main` después.

### 8.3 Rollback de datos

Si la versión fallida ejecutó migraciones o corrompió datos, restaura el respaldo
tomado antes del despliegue (sección 7.4). Empareja siempre imagen y base de datos:
una imagen antigua contra un esquema nuevo puede fallar.

### 8.4 Cierre del rollback

1. `docker compose ps` con ambos servicios `healthy`.
2. Re-ejecutar todos los smoke tests de la sección 6.
3. Revisar `docker compose logs --tail=100 backend`.
4. Registrar el incidente: commit fallido, tag restaurado, respaldo usado.

## 9. Troubleshooting

| Síntoma | Causa probable | Solución |
|---|---|---|
| `docker compose config` falla por `JWT_SECRET` o `CORS_ORIGIN` | Variable vacía o ausente | Definirla en `.env`; `JWT_SECRET` con 32+ caracteres. |
| Backend reinicia en bucle con `Configuración inválida` | Secreto JWT ausente o corto | Corregir `.env` y `docker compose up -d`. |
| `backend` unhealthy | Migraciones, permisos o DB inaccesible | `docker compose logs backend`; revisar `/app/data` y `DB_PATH`. |
| Frontend responde `502 Bad Gateway` | Backend caído o no healthy | `docker compose ps`; `docker compose logs backend`; verificar `backend:3000`. |
| `429 Too Many Requests` en auth | Rate limit alcanzado | Esperar la ventana o ajustar `AUTH_RATE_LIMIT_*`. |
| Errores CORS en el navegador | Origen no incluido | Ajustar `CORS_ORIGIN` al origen exacto (esquema, host y puerto). |
| `EACCES` al escribir SQLite | Volumen sin permisos para `node` | `docker compose run --rm --no-deps -u root --entrypoint sh backend -c 'chown -R node:node /app/data'` |
| `node-gyp` al instalar `better-sqlite3` | Base musl o sin prebuild | Mantener `node:22-slim`; si no hay prebuild, añadir `python3 make g++` en la etapa `deps`. |
| Puerto `8080` ocupado | Otro servicio en el host | Cambiar `FRONTEND_PORT` en `.env`. |
| Los datos desaparecieron | Se ejecutó `docker compose down -v` | Restaurar el último respaldo (sección 7.4). |
| `docker compose pull` no encuentra la imagen | Compose usa nombres locales `delivery-app-*` | Retagear la imagen de GHCR (sección 5.2) o ajustar `image:` en Compose. |
| `denied` al bajar de GHCR | Paquete privado sin sesión | `docker login ghcr.io` con un token que tenga `read:packages`. |
| `SQLITE_BUSY` | Múltiples procesos escribiendo | Mantener una sola instancia del backend sobre el volumen. |

Para inspeccionar logs con rotación ya configurada (10 MB x 3 archivos):

```bash
docker compose logs --tail=100 -f backend
docker compose logs --tail=100 -f frontend
```

## 10. Checklist rápido

Antes de desplegar:

- [ ] `.env` con `JWT_SECRET` de 32+ caracteres y `CORS_ORIGIN` correcto.
- [ ] Respaldo de SQLite tomado.
- [ ] `IMAGE_TAG` identificable (SHA del commit).
- [ ] `docker compose config` válido.

Después de desplegar:

- [ ] `docker compose ps` con ambos servicios healthy.
- [ ] Sección 6 de smoke tests en verde.
- [ ] Logs sin errores repetitivos.
- [ ] Respaldo post-despliegue o verificación del previo.
