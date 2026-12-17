# Auditoría final de DeliveryApp

> Registro de la entrega anterior. Para los resultados posteriores a `0e4a1e7`, consultar el [taller de seguridad](docs/evidencias/taller/README.md).

**Resultado local** — 201 pruebas aprobadas de 201, build de Vue correcto y cero vulnerabilidades reportadas por `npm audit` en los dos paquetes. [Verificación y registros](docs/evidencias/verificacion-final.md) · [Matriz completa de la guía](docs/checklist-entrega.md).

El trabajo se hizo con Codex sobre `main` en `e9f4326`. Se conservan historial, arquitectura por capas y diseño de la interfaz. El único commit nuevo es local y pertenece al ejercicio de mantenimiento. La entrega principal queda disponible para revisión humana antes del commit. No hay una calificación oficial ni evidencia de cumplimiento integral del reto externo.

## Diagnóstico y resolución

| Criterio | Situación inicial | Cambios y evidencia | Límite |
|---|---|---|---|
| Contexto 30% | El kit existía desde `f53f360`, pero mencionaba Axios, middleware en singular y reglas antiguas | [AGENTS](AGENTS.md), [contrato](docs/api.md), [dominio](docs/dominio.md), Mermaid, casos borde y revisión de MedApp | Kit original confirmado por Git. Exploración de MedApp acreditada en esta revisión |
| Prompts y revisión humana 20% | Bitácora con errores, sin cinco prompts completos ni vínculo sistemático a Git | [Registro conservado](docs/prompts-log.md) y cinco reconstrucciones con cinco bloques, intervención humana, prompt correctivo, regla, prueba y commit | Las reconstrucciones no son transcripciones. Revisar el diff y preparar la defensa oral |
| QA y seguridad 25% | Inventario de 95 obsoleto, sin pruebas de componentes o salud, alta de operadores pública, JWT de un día y credenciales demo fijas | [QA y once incidencias](docs/qa-plan.md), [TDD](docs/evidencias/tdd/README.md), [trece amenazas](docs/security-plan.md), 152 pruebas backend y 49 frontend | Falta acreditar los comandos dentro de OpenCode. Sin cobertura porcentual ni E2E de navegador real |
| Pipeline y mantenimiento 25% | Flujo único, escaneo de nombres, sin publicación SemVer ni ensayo verificable de rollback o reto cruzado | [CI](.github/workflows/ci.yml), [GHCR](.github/workflows/docker.yml), [ensayo manual](.github/workflows/rollback.yml), [rama de simulación](docs/mantenimiento.md) y [operaciones](docs/operaciones.md) | Validación local de YAML y de Compose. Faltan ejecución remota, imágenes, rollback con Docker y reto real |

## Controles y decisiones de implementación

- Alta pública solo de clientes. Solicitar `operator` devuelve 403. La CLI recibe la contraseña por entrada estándar, no emite JWT y rechaza correos repetidos. La semilla requiere contraseña externa y un entorno de desarrollo o pruebas. Revisar manualmente los operadores existentes y rotar cualquier credencial demo anterior.
- JWT HS256 limitado a 15 minutos. El navegador borra sesión y pedidos al salir, vencer o recibir 401 protegido. Se conserva `localStorage` con riesgo de lectura por XSS. Se validan etiquetas script en campos visibles y se prueba el escape de Vue. Se conserva SQL parametrizado, propiedad, RBAC, Helmet, CORS y límite de 10 KiB. La confianza de proxy se restringió a la topología nginx.
- Ambas rutas de salud ejecutan `SELECT 1`. RED reprodujo cuatro fallos, GREEN pasó cuatro pruebas y el refactor aisló controlador y modelo. El [humo local](docs/evidencias/smoke-local.log) cerró SQLite y recibió 503, con respaldo reabierto y pedido confirmado. Se rechazan cantidades y centavos fuera del rango seguro. El precio sigue procediendo del formulario.
- Se incorporaron pruebas unitarias de servicios y validadores, chequeos de producción y SE-01/02/03, componentes Vue, sesiones con temporizador, fechas y montos. La primera ejecución simultánea de ambas suites agotó el tiempo de un caso de bcrypt. Se repitió en serie sin cambiar los límites ni quitar aserciones. Vite compiló 46 módulos. Las dependencias de pruebas se ajustaron con dos overrides transitivos. [Salidas limpias](docs/evidencias/suites-build-audit.log).
- Se retiraron del índice tres archivos de dist que aún incluían la interfaz anterior. El build los genera localmente. Los DOCX se conservan sin seguimiento y se excluyen de los comandos de entrega.

## Estado de entrega y acciones externas

1. Revisar y explicar los cambios. Abrir OpenCode en un entorno configurado, comprobar `/audit-sec` en Plan y documentar las decisiones humanas. Acreditar `/tdd` en una sesión limpia ante una regla real nueva. No atribuir a OpenCode las ejecuciones de Codex.
2. Publicar la rama revisada, abrir un PR hacia main, comprobar los jobs y fusionar solo con CI verde. Confirmar en [Actions](https://github.com/santimp309/delivery-app/actions) que el push a main publicó `ghcr.io/santimp309/delivery-app-backend` y `ghcr.io/santimp309/delivery-app-frontend` con SHA y latest. La publicación efectiva y los digests están pendientes.
3. Tras publicar una versión aprobada, ejecutar el [ensayo aislado](docs/evidencias/rollback/README.md) en Docker o desde Actions. Adjuntar salida, SHA y URL. Probar por separado el despliegue y recuperación con imágenes del registro. Sin Docker Engine local solo se verificaron configuración, tags simulados y sintaxis.
4. Completar el [intercambio entre equipos](docs/mantenimiento.md) con consigna docente, OpenCode y PR verdes. El commit `74f7927` en `mantenimiento/fecha-invalida` es una simulación local, con fallo reproducido y 30/30 pruebas de su propia rama. No se mezcló con main.

## Comandos de entrega

Desde la raíz, tras la revisión. El alcance explícito evita incluir los dos documentos personales. Los comandos de publicación son instrucciones para el equipo. No se han ejecutado.

```bash
git switch -c entrega/correccion-integral
git add -A -- .github .gitleaks.toml .gitignore .opencode AGENTS.md README.md AUDITORIA_FINAL.md backend frontend docker-compose.yml docker-compose.prod.yml docs scripts
git diff --cached --check
node scripts/check-sensitive.mjs
git diff --cached --stat
git diff --cached
git commit -m "fix: asegurar altas y sesiones, verificar salud y preparar entrega continua"
git push -u origin entrega/correccion-integral
```

Abrir el PR desde [la comparación de ramas](https://github.com/santimp309/delivery-app/compare/main...entrega/correccion-integral) tras el push. Después de fusionar y verificar main, si el equipo elige `v1.0.0` como primera publicación y el tag está libre, ejecutar lo siguiente.

```bash
git switch main
git fetch origin --tags
git pull --ff-only origin main
git tag -a v1.0.0 -m "DeliveryApp v1.0.0"
git push origin refs/tags/v1.0.0
```

No reutilizar etiquetas. Comprobar la segunda ejecución de CI y anotar los dos digests antes de desplegar. Para la siguiente versión seleccionar el incremento semántico adecuado.

## Inventario de cambios

La lista siguiente compara la entrega local con `e9f4326` e incluye los archivos nuevos. Los cambios del ejercicio independiente se pueden consultar en [su commit y estadísticas](docs/evidencias/mantenimiento/commit.log).

### Archivos creados (45)

- `.github/workflows/` — `docker.yml`, `rollback.yml`
- Raíz — `.gitleaks.toml`, `AUDITORIA_FINAL.md`, `docker-compose.prod.yml`
- `.opencode/commands/` — `audit-sec.md`
- `backend/scripts/` — `create-operator.js`
- `backend/src/controllers/` — `healthController.js`
- `backend/src/models/` — `healthModel.js`
- `backend/src/utils/` — `textValidators.js`
- `backend/tests/` — `authService.test.js`, `envValidators.test.js`, `health.test.js`, `orderService.test.js`, `textValidators.test.js`
- `docs/` — `checklist-entrega.md`, `mantenimiento.md`
- `docs/evidencias/` — `backend-tests.log`, `controles.log`, `frontend-tests.log`, `git-y-secretos.log`, `referencia-medapp.log`, `smoke-local.log`, `suites-build-audit.log`, `timeout-paralelo.log`, `verificacion-final.md`
- `docs/evidencias/mantenimiento/` — `cambio.patch`, `commit.log`, `green.log`, `red.log`
- `docs/evidencias/rollback/` — `README.md`
- `docs/evidencias/tdd/` — `README.md`, `green.log`, `red.log`, `refactor-backend.log`, `refactor-frontend.log`
- `frontend/src/` — `session.js`
- `frontend/tests/` — `OrderDetailPanel.test.js`, `OrderStatusBadge.test.js`, `RegisterView.test.js`, `ordersUtils.test.js`, `session.test.js`
- `scripts/` — `check-sensitive.mjs`, `rollback-drill.sh`, `smoke-local.mjs`

### Archivos modificados (38)

- `.github/workflows/` — `ci.yml`
- Raíz — `.gitignore`, `AGENTS.md`, `README.md`, `docker-compose.yml`
- `.opencode/commands/` — `tdd.md`
- `backend/` — `.dockerignore`, `.env.example`, `Dockerfile`, `package.json`
- `backend/src/` — `app.js`
- `backend/src/db/` — `connection.js`, `seed.js`
- `backend/src/services/` — `authService.js`, `orderService.js`
- `backend/src/utils/` — `envValidators.js`
- `backend/tests/` — `auth.test.js`, `db.test.js`, `orders.test.js`, `security.test.js`
- `docs/` — `api.md`, `dominio.md`, `operaciones.md`, `prompts-log.md`, `qa-plan.md`, `security-plan.md`
- `frontend/` — `.dockerignore`, `Dockerfile`, `nginx.conf`, `package-lock.json`, `package.json`, `vite.config.js`
- `frontend/src/` — `App.vue`, `main.js`
- `frontend/src/services/` — `api.js`, `authService.js`
- `frontend/src/views/` — `RegisterView.vue`
- `frontend/tests/` — `authStore.test.js`

### Archivos retirados del índice (3)

- `frontend/dist/assets/` — `index-BOs8jfyV.js`, `index-DOWHX7Dy.css`
- `frontend/dist/` — `index.html`
