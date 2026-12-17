# Operación de DeliveryApp

## Topología y requisitos

El navegador llega a nginx en el puerto 8080. Nginx sirve Vue y reenvía `/health` y `/api/` a `backend:3000` por la red privada de Compose. El backend Node 22 usa SQLite en modo WAL en `/app/data/delivery.db`. El volumen `delivery_data` conserva los datos al recrear contenedores bajo el mismo proyecto. Mantener una sola instancia del backend. Las imágenes [backend](../backend/Dockerfile) y [frontend](../frontend/Dockerfile) son multi-etapa y ejecutan como `node` y `nginx`.

Para desarrollo se usaron Node 22.24.0 y npm 10.9.9. Si falta un binario nativo hacen falta Python 3, make y un compilador C++. Para los comandos siguientes usar Bash, curl y OpenSSL. Para contenedores usar Docker Engine con Compose v2 compatible con `!reset` y `--wait`. Se validó la configuración con Compose 2.39.4. En un servidor público terminar TLS antes de exponer la aplicación y restringir el acceso a la base y a las copias.

## Entorno

| Variable | Uso |
|---|---|
| `JWT_SECRET` | Obligatoria fuera de pruebas. Generar 32 bytes aleatorios como hexadecimal. Rotar invalida las sesiones. No pasar como argumento de build |
| `CORS_ORIGIN` | Lista de orígenes exactos separados por comas. Vite usa `http://localhost:5173`. Compose requiere un valor, por defecto en la plantilla `http://localhost:8080` |
| `PORT`, `DB_PATH` | Local 3000 y `backend/delivery.db` al ejecutar desde backend. En Compose 3000 y `/app/data/delivery.db` |
| `NODE_ENV` | `development` local, `production` en Compose, `test` solo en pruebas |
| `TRUST_PROXY` | Compose define `nginx` para un único salto y sobrescribe X-Forwarded-For. Dejar sin definir en acceso directo |
| `AUTH_RATE_LIMIT_WINDOW_MS`, `AUTH_RATE_LIMIT_MAX` | Ventana de 900000 ms y 10 intentos de autenticación por IP y proceso |
| `DEMO_PASSWORD` | Solo para sembrar datos locales, al menos ocho caracteres |
| `VITE_API_URL` | Opcional en desarrollo. Por defecto `/api`. No incluir secretos en variables Vite |
| `FRONTEND_PORT` | Puerto del host, 8080 por defecto. Ajustar el origen si cambia |
| `IMAGE_TAG` | `local` en build local. Para GHCR seleccionar una etiqueta publicada o el SHA completo |
| `GHCR_REPOSITORY` | Opcional para forks, en minúsculas. Por defecto `ghcr.io/santimp309/delivery-app` |

## Desarrollo sin Docker

Desde la raíz, crear el entorno de backend solo si aún no existe. Usar una clave diferente para cada entorno.

```bash
cd backend
umask 077
if [ ! -e .env ]; then
  sed '/^JWT_SECRET=/d' .env.example > .env
  printf 'JWT_SECRET=%s\n' "$(openssl rand -hex 32)" >> .env
fi
npm ci
npm run dev
```

En otra terminal desde la raíz ejecutar `cd frontend && npm ci && npm run dev` y abrir `http://localhost:5173`. El servidor migra al iniciar. `npm run migrate` permite hacerlo explícitamente en backend.

### Demostración local opcional

Usar una base exclusiva de desarrollo con `NODE_ENV=development`. Desde `backend/` ejecutar lo siguiente en Bash.

```bash
read -rsp 'Clave temporal de demostración: ' DEMO_PASSWORD
echo
DEMO_PASSWORD="$DEMO_PASSWORD" npm run seed
unset DEMO_PASSWORD
```

Crea `ana@example.com` (cliente) y `carlos@example.com` (operador) con la clave elegida. La semilla es idempotente, no cambia contraseñas existentes. En producción se rechaza. Antes de actualizar una instalación antigua revisar cuentas privilegiadas y de demostración, sustituir credenciales conocidas y rotar el JWT. No se eliminan cuentas existentes automáticamente.

### Aprovisionar un operador

Solo administradores del servidor con acceso autorizado a la base. Desde `backend/` usar la CLI sin dejar la contraseña en argumentos o historial.

```bash
read -rsp 'Clave del operador: ' OPERATOR_PASSWORD
echo
printf '%s' "$OPERATOR_PASSWORD" | npm run create-operator -- "Operador Norte" operador@example.com
unset OPERATOR_PASSWORD
```

En Compose, desde la raíz, sustituir el comando del pipe por `docker compose exec -T backend node scripts/create-operator.js "Operador Norte" operador@example.com`. En producción usar la función `delivery_prod` definida más abajo en lugar de `docker compose`. El correo debe ser nuevo, la contraseña debe tener al menos ocho caracteres y la CLI solo devuelve el ID. El operador accede por el login normal. No existe endpoint de promoción.

## Compose local

Preparar `.env` de la raíz con permisos privados. Usar `config --quiet` para evitar imprimir secretos.

```bash
umask 077
if [ ! -e .env ]; then
  sed '/^JWT_SECRET=/d' .env.example > .env
  printf 'JWT_SECRET=%s\n' "$(openssl rand -hex 32)" >> .env
fi
docker compose config --quiet
docker compose up -d --build --wait --wait-timeout 150
docker compose ps
```

El backend ejecuta migraciones idempotentes al arrancar. Su healthcheck consulta SQLite. El frontend espera `service_healthy` y sondea la portada y el alias de salud a través de nginx. `docker compose down` conserva el volumen. Evitar `down -v` con datos reales.

## Publicación y despliegue GHCR

[CI](../.github/workflows/ci.yml) exige pruebas de backend, frontend, build, humo y Security Gate. Para PR hacia main se construye y valida el stack sin publicar. En push a main, [Docker](../.github/workflows/docker.yml) publica SHA completo y `latest`. Una etiqueta `vMAJOR.MINOR.PATCH` de un commit alcanzable desde main genera SHA y versión. Los tags que empiezan por `v` se vuelven a verificar y un formato inválido falla. El token de GitHub obtiene escritura de paquetes solo en el job de publicación. No se despliega automáticamente sobre un servidor.

Las imágenes previstas del origen actual son `ghcr.io/santimp309/delivery-app-backend` y `ghcr.io/santimp309/delivery-app-frontend`. Verificar que ambas existen para la misma versión en [GitHub Actions](https://github.com/santimp309/delivery-app/actions) y GHCR. Si son privadas usar `docker login ghcr.io` con permiso de lectura de paquetes. Los tags siguientes son ejemplos de operación. Su publicación está pendiente.

```bash
delivery_prod() {
  docker compose -f docker-compose.yml -f docker-compose.prod.yml "$@"
}
export IMAGE_TAG=v1.0.0
delivery_prod config --quiet
delivery_prod config --images
delivery_prod pull
delivery_prod up -d --no-build --wait --wait-timeout 150
delivery_prod ps
```

Usar el mismo directorio y nombre de proyecto para conservar el volumen. Para separar entornos definir antes un `COMPOSE_PROJECT_NAME` propio y un puerto libre. El [override](../docker-compose.prod.yml) elimina ambos builds. Anotar versión y digests, actualizar `IMAGE_TAG` en el entorno persistente tras comprobar el resultado y evitar `latest` para restauraciones. Incrementar PATCH para correcciones compatibles, MINOR para funciones compatibles y MAJOR para cambios incompatibles. La restricción de registro modifica el contrato anterior.

## Smoke test

```bash
BASE_URL=http://localhost:8080
curl -fsSI "$BASE_URL/"
curl -fsS -w '\nHTTP %{http_code}\n' "$BASE_URL/health"
curl -fsS -w '\nHTTP %{http_code}\n' "$BASE_URL/api/health"
```

La portada debe responder 200 y servir HTML. Ambas rutas de salud deben responder 200 con `{"status":"ok","database":"connected"}`. Un fallo de consulta devuelve 503 con `{"status":"error","database":"disconnected"}` y hace fallar `curl -f`. Verificar en un entorno de prueba que un cliente pueda crear y listar un pedido y que un operador pueda confirmarlo. Para comprobar ese flujo con datos desechables ejecutar `node scripts/smoke-local.mjs` desde la raíz tras instalar backend. [Salida local](evidencias/smoke-local.log).

## Copias y restauración

El modo WAL requiere un respaldo consistente. Usar [la API de backup](../backend/scripts/backup.js) en línea. Crear una copia diaria y otra antes de actualizar. Guardar el archivo fuera del volumen con acceso restringido y comprobar que se puede abrir. Para desarrollo local ejecutar `cd backend && npm run backup`.

```bash
umask 077
mkdir -p backups
delivery_prod exec -T backend npm run backup
delivery_prod exec -T backend ls -lt /app/data/backups/
read -rp 'Nombre del respaldo recién creado, con extensión .db: ' snapshot
delivery_prod cp "backend:/app/data/backups/$snapshot" "./backups/$snapshot"
```

Para restaurar, bloquear escrituras, comprobar la copia y su compatibilidad con el esquema. Conservar previamente una copia del estado actual. Con los contenedores creados y el respaldo seleccionado en `snapshot`, ejecutar cada paso solo si el anterior tuvo éxito.

```bash
test -s "./backups/$snapshot"
delivery_prod stop frontend backend
delivery_prod cp "./backups/$snapshot" backend:/app/data/restore.db
delivery_prod run --rm --no-deps -u root --entrypoint sh backend -ec '
  cd /app/data
  test -s restore.db
  node -e "const D=require(\"better-sqlite3\");const db=new D(\"restore.db\",{readonly:true});if(db.pragma(\"integrity_check\",{simple:true})!==\"ok\")process.exit(1)"
  chown node:node restore.db
  rm -f delivery.db-wal delivery.db-shm
  mv restore.db delivery.db
'
delivery_prod up -d --no-build --force-recreate --wait --wait-timeout 150
```

Repetir el humo, verificar un registro previo y anotar qué escrituras podrían haberse perdido. El humo local comprobó la integridad de una copia reabierta. Falta probar esta sustitución en Compose.

## Rollback de versión

Ejemplo de incidente de `v1.1.0` a `v1.0.0`. Antes de desplegar una nueva versión, conservar los dos digests estables, tomar el respaldo y registrar un pedido de control en el entorno de ensayo. Ante 503 o fallos de negocio, detener el tráfico de escritura, guardar diagnósticos sin secretos y verificar compatibilidad de la base con la versión previa.

```bash
delivery_prod ps
delivery_prod logs --tail=80 backend
export IMAGE_TAG=v1.0.0
delivery_prod pull
delivery_prod up -d --no-build --force-recreate --wait --wait-timeout 150
curl -fsS "$BASE_URL/health"
delivery_prod ps
```

Repetir los smoke tests, iniciar sesión y comprobar el pedido de control. Si el esquema es incompatible, restaurar primero el respaldo correspondiente con ambos servicios detenidos. Mantener el tag estable en `.env`. Registrar incidente, hora, digests, evidencia de datos y resolución mediante PR. El [ensayo aislado](evidencias/rollback/README.md) usa imágenes locales y no necesita GHCR. Sigue pendiente de ejecución.

## Diagnóstico

| Síntoma | Acción |
|---|---|
| Configuración inválida o bucle de arranque | Verificar longitud del secreto sin imprimirlo, permisos de `/app/data` y migraciones |
| 502 o frontend no saludable | Revisar `docker compose ps` y logs de ambos servicios, comprobar backend:3000 y recrear nginx si cambió la IP |
| 503 | Revisar SQLite, sistema de archivos y volumen antes de recuperar servicio |
| Error CORS o 429 | Comprobar origen exacto, IP del proxy y ventana de limitación |
| Puerto ocupado | Ajustar FRONTEND_PORT y CORS_ORIGIN en conjunto |
| Base aparentemente vacía | Verificar proyecto Compose y volumen antes de intentar restaurar |
| GHCR denegado o tag ausente | Confirmar permisos, ruta en minúsculas, tag y publicación de ambos paquetes |
| Error nativo de better-sqlite3 | Comprobar versión de Node y compilador de la etapa deps. Evitar reutilizar node_modules de otro sistema |
