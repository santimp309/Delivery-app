# Verificación final local

Sesión del 16 al 17 de diciembre de 2026, hora de La Paz. Linux con Node 22.24.0, npm 10.9.9 y Vitest 5.1.2. Base `main` y `origin/main` en `e9f4326`. Los resultados corresponden a los cambios locales de la entrega. Ver [inventario y decisiones](../../AUDITORIA_FINAL.md) y [checklist](../checklist-entrega.md).

## Instalación limpia y ejecución real

| Directorio | Comando | Salida observada | Código |
|---|---|---|---:|
| backend | `npm ci` | 148 paquetes añadidos | 0 |
| backend | `npm test` | 9 archivos, 152 aprobadas, 9.09 s | 0 |
| backend | `npm audit --audit-level=high` | 0 vulnerabilidades reportadas | 0 |
| frontend | `npm ci` | 125 paquetes añadidos. Aviso de obsolescencia de whatwg-encoding 3.1.1 | 0 |
| frontend | `npm test` | 8 archivos, 49 aprobadas, 9.20 s | 0 |
| frontend | `npm run build` | Vite 6.4.6, 46 módulos, 3.82 s | 0 |
| frontend | `npm audit --audit-level=high` | 0 vulnerabilidades reportadas | 0 |
| raíz | `node scripts/smoke-local.mjs` | CLI, HTTP, creación, permisos, cambio de estado, copia íntegra y 503 tras cerrar SQLite | 0 |

[Salida de las dos suites, build y npm audit](suites-build-audit.log) y [salida del humo](smoke-local.log). Se usó `NO_COLOR=1` para legibilidad. El [detalle de backend](backend-tests.log) y [frontend](frontend-tests.log) corresponde a ejecuciones adicionales con `--reporter=verbose`. Se retiraron líneas vacías finales de los registros para la revisión de espacios en Git.

La ejecución simultánea previa de ambos paquetes dejó 151/152 en backend por [timeout en bcrypt](timeout-paralelo.log). La ejecución en serie conservó el mismo umbral de 5000 ms. La instalación inicial del frontend informó cuatro vulnerabilidades moderadas. `npm audit fix --package-lock-only --ignore-scripts` no las resolvió. La actualización de Vue Test Utils dejó cinco alertas transitivas. Los overrides limitados a js-beautify resolvieron los hallazgos del árbol instalado. Se deben reevaluar al actualizar.

## Controles del repositorio

- `git status --short --branch` muestra los cambios de entrega, tres bajas del índice para dist y dos DOCX locales ajenos al commit. Se verificaron `git diff --check` y `git diff --cached --check` y se repitió el chequeo completo con un índice temporal que incluyó los archivos nuevos. [Git y escaneo de historial](git-y-secretos.log).
- `node scripts/check-sensitive.mjs` pasó en el repositorio. En un índice de prueba aislado con `config/.env.production` y `cache.sqlite3-wal` devolvió 1 como corresponde. Gitleaks 8.24.3 con `git --config .gitleaks.toml --redact --log-opts="--all" .` revisó los 16 commits locales, incluida la rama del ejercicio, sin alertas. Con `dir` se revisó también el árbol completo exportado del índice temporal. El control sintético independiente produjo exactamente una detección y código 1. Las advertencias de [controles.log](controles.log) pertenecen a los controles negativos.
- `actionlint` 1.7.7 validó los tres YAML. Se ejecutó el bloque de selección de etiquetas con eventos simulados y un SHA local válido. Dio `latest`, `v1.0.0` y `v1.1.0`, rechazó `v1.x` y omitió publicación en PR. `bash -n scripts/rollback-drill.sh` y `git apply --check docs/evidencias/mantenimiento/cambio.patch` pasaron.
- Se validaron los archivos obligatorios del checklist, los enlaces relativos Markdown y los ejemplos JSON del contrato. El [TDD](tdd/README.md), [MedApp](referencia-medapp.log) y [ensayo interno](mantenimiento/green.log) tienen resultados separados. Ninguno se suma a las **201 pruebas** de la entrega.

## Contenedores y límites de la evidencia

Sin comando docker, socket del daemon ni OpenCode. Se usaron binarios temporales de Compose, actionlint y Gitleaks, verificados mediante SHA-256. Con variables de prueba y sin imprimir secretos, Docker Compose independiente 2.39.4 ejecutó los equivalentes de estos comandos.

```bash
docker compose config --quiet
docker compose -f docker-compose.yml -f docker-compose.prod.yml config --quiet
docker compose -f docker-compose.yml -f docker-compose.prod.yml config --images
FRONTEND_PORT=127.0.0.1:0 docker compose --env-file /dev/null -p delivery-drill-test -f docker-compose.yml config --quiet
```

La configuración resultante de producción usa las dos imágenes esperadas, sin build local, con volumen en `/app/data` y dependencia saludable. El ejemplo `v1.0.0` se usó para validar nombres. No se creó la etiqueta. [Salida de controles](controles.log).

Quedan pendientes la ejecución remota de GitHub Actions, imágenes y digests GHCR, arranque real con nginx, persistencia tras recrear el volumen de trabajo sin borrarlo, restauración en contenedores, [rollback](rollback/README.md), comandos en OpenCode, revisión humana y mantenimiento cruzado. No se realizaron push, PR ni despliegues externos.
