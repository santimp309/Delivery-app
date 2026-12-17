# Plan de QA y bitácora de defectos

## Riesgos y estrategia

Priorizamos pérdida de aislamiento entre clientes, elevación de privilegios, estados imposibles, importes incorrectos, credenciales y disponibilidad. La pirámide deseada usa pruebas unitarias rápidas en la base, integración de API y componentes en el medio y humo sobre el sistema ejecutable en la cima. Hoy predominan las pruebas HTTP del backend.

- **Base.** Vitest aísla servicios con modelos simulados, validadores puros, fechas, moneda, Pinia y guards. Verificar tanto valores como ausencia de escrituras en rechazos.
- **Integración.** Supertest usa Express y better-sqlite3 en memoria. Se cubren rutas, persistencia y SE-01/02/03. Vue Test Utils monta componentes en jsdom y valida texto, clases, eventos y navegación.
- **Humo.** [Script local](../scripts/smoke-local.mjs) con puerto del sistema, base temporal en disco, CLI, autenticación, pedidos, respaldo y conexión cerrada. El workflow [Docker](../.github/workflows/docker.yml) exige salud de Compose y consulta ambos endpoints antes de publicar.

## Aislamiento y convenciones

Usar preparación, acción y aserción. Nombres descriptivos, datos ficticios y constantes para límites. Vitest fija `NODE_ENV=test`, se omite dotenv y `connection.js` fuerza `:memory:`. Migrar antes de sembrar. En integración crear clientes por HTTP y operadores por `provisionOperator` seguido de login real. En pedidos y seguridad limpiar pedidos y usuarios antes de crear cuentas y vaciar pedidos en cada caso. En autenticación limpiar usuarios por caso. Cerrar conexiones propias y restaurar espías y variables. Activar explícitamente el limitador en los casos 429.

En unitarias usar `vi.mock` para la dependencia de la capa inferior y reiniciar dobles por caso. En Vue usar Pinia nueva, `tests/setup.js` para almacenamiento simulado, historial en memoria, `fetch` simulado y reloj controlado para vencimientos. Ningún test depende de un servicio remoto o credenciales reales.

## Inventario verificado

Resultados de [instalación, suites, build y auditorías](evidencias/taller/verificacion.log) en Node 22.24.0, npm 10.9.9 y Vitest 5.1.2. **215 de 215 pruebas en 17 archivos**. Se conservaron las 201 pruebas de la [línea base](evidencias/verificacion-final.md). El [ciclo RED y GREEN](evidencias/taller/README.md) incorpora 14 casos de seguridad.

| Archivo en backend/tests | Tipo y cobertura | Casos |
|---|---|---:|
| [auth.test.js](../backend/tests/auth.test.js) | HTTP y middleware, alta, login, identidad y rol | 17 |
| [authService.test.js](../backend/tests/authService.test.js) | Servicio, roles, perfil seguro y duplicados | 5 |
| [db.test.js](../backend/tests/db.test.js) | Esquema, restricciones, semilla y bloqueo en producción | 9 |
| [envValidators.test.js](../backend/tests/envValidators.test.js) | Límites del secreto y orígenes vacíos | 8 |
| [health.test.js](../backend/tests/health.test.js) | Consulta y fallo en ambas rutas | 4 |
| [orderService.test.js](../backend/tests/orderService.test.js) | Total, normalización, permisos y secuencias sin SQLite | 9 |
| [orders.test.js](../backend/tests/orders.test.js) | API completa, filtros, límites, propiedad y máquina de estados | 54 |
| [security.test.js](../backend/tests/security.test.js) | SE-01/02/03, CORS, cabeceras, cuota, errores, secreto, payload, texto plano, edad y permisos sin escrituras | 54 |
| [textValidators.test.js](../backend/tests/textValidators.test.js) | Etiquetas script y texto permitido | 6 |
| **Backend** | **9 archivos** | **166** |

| Archivo en frontend/tests | Tipo y cobertura | Casos |
|---|---|---:|
| [authStore.test.js](../frontend/tests/authStore.test.js) | Sesión y persistencia Pinia | 8 |
| [orderStore.test.js](../frontend/tests/orderStore.test.js) | Listado, filtros, selección, mutaciones y errores | 13 |
| [router.test.js](../frontend/tests/router.test.js) | Guards de acceso, rol y redirección | 8 |
| [session.test.js](../frontend/tests/session.test.js) | Vencimiento, 401, carreras entre sesiones | 5 |
| [ordersUtils.test.js](../frontend/tests/ordersUtils.test.js) | UTC, ISO, ausencia de fecha y BOB | 3 |
| [OrderStatusBadge.test.js](../frontend/tests/OrderStatusBadge.test.js) | Seis estados y texto desconocido | 7 |
| [OrderDetailPanel.test.js](../frontend/tests/OrderDetailPanel.test.js) | Detalle, campos vacíos, eventos y XSS | 4 |
| [RegisterView.test.js](../frontend/tests/RegisterView.test.js) | Formulario y payload sin rol | 1 |
| **Frontend** | **8 archivos de prueba más setup.js de soporte** | **49** |

## Ejecución y aceptación

```bash
(cd backend && npm ci && npm test && npm audit --audit-level=high)
(cd frontend && npm ci && npm test && npm run build && npm audit --audit-level=high)
(cd backend && npm test -- tests/security.test.js)
(cd frontend && npm test -- tests/session.test.js)
node scripts/smoke-local.mjs
node scripts/check-sensitive.mjs
gitleaks git --config .gitleaks.toml --redact --log-opts="--all" .
git diff --check
```

1. Aplicar [`/tdd`](../.opencode/commands/tdd.md) a una regla verificable. Comprobar un fallo por el requisito, implementar el mínimo y refactorizar sin cambiar la prueba. Ver [salidas del ciclo de salud](evidencias/tdd/README.md). La bitácora anterior vincula los límites de negocio con `8591495` y `cdb2305`.
2. Cubrir flujo normal, bordes y rechazo sin efectos. Exigir que el cliente ajeno no pueda leer ni cambiar datos y que el operador siga operando. Actualizar contrato, dominio, pruebas y bitácora en conjunto.
3. Aceptar localmente con suites completas, build, humo y controles de seguridad correctos. Revisar el diff con el equipo. En CI deben pasar los dos jobs de pruebas, el Security Gate y el job Docker aplicable al evento. Un hallazgo alto/crítico de npm, un secreto o un archivo prohibido debe bloquear la entrega. Un PR nunca publica.
4. Tras desplegar verificar imágenes, salud, persistencia y [rollback](operaciones.md). La última ejecución local tuvo 166/166, 49/49, Vite 6.4.6 con 46 módulos y 0 vulnerabilidades reportadas por paquete. La ejecución remota está pendiente.

## Test Log o Bitácora de Defectos

Las entradas históricas se apoyan en [la bitácora original](prompts-log.md). Los conteos antiguos corresponden a ese momento.

| ID | Módulo | Defecto | Severidad | Reproducción | Corrección | Prueba de regresión | Estado | Evidencia |
|---|---|---|---|---|---|---|---|---|
| D01 | db | Comparación ESM no portable | Media | Ejecutar CLI con ruta Windows | pathToFileURL | Migraciones y seed, repetir CLI Windows | Corregido, Windows pendiente | I-01, b0b1102 |
| D02 | Instalación | node-gyp sin binario compatible | Alta | Node 26 Windows con versión 11 | better-sqlite3 13 | npm ci y db.test.js | Linux verificado | I-01, b0b1102 |
| D03 | JWT | Campos iat y exp en identidad | Alta | Comparar req.user al autenticar | Extraer id y role | auth.test.js | Corregido | I-02, 1f44f7d |
| D04 | Pedidos | Propuesta de 409 al saltar estados | Media | Pasar de pending a delivered | Mantener 400 | orders.test.js | Prevenido en Plan | I-03, 9ca41e9 |
| D05 | Vue | localStorage.clear indefinido en jsdom | Alta | Ejecutar suites sin setup en entorno original | Mock en memoria | authStore y router | Corregido | I-04, 83cfc46 |
| D06 | Paneles | Hora SQLite interpretada como local | Media | Formatear hora UTC sin zona | Normalizar a ISO UTC | ordersUtils.test.js | Corregido | I-05, 4954237 |
| D07 | Salud | 200 aunque la consulta falle y alias ausente | Alta | Simular fallo en prepare | SELECT 1 y 503 | health.test.js | Corregido | [RED](evidencias/tdd/red.log), [GREEN](evidencias/tdd/green.log) |
| D08 | Registro | Autocreación de operadores | Crítica | Solicitar operator por POST | 403 y CLI | security y RegisterView | Corregido | [Humo](evidencias/smoke-local.log) |
| D09 | Sesión | Datos tras 401 o cambio de cuenta | Alta | Vencer JWT con panel abierto | Reinicio y redirección | session.test.js | Corregido | [Vue](evidencias/frontend-tests.log) |
| D10 | Entorno QA | Semilla superó 5 s con ambos paquetes simultáneos | Media | Lanzar las dos suites en paralelo bajo carga | Ejecutar paquetes en secuencia localmente | db.test.js sin cambiar timeout | Repetición aprobada, riesgo de carga | [Extracto](evidencias/timeout-paralelo.log) |
| D11 | Dependencias | Alertas moderadas transitivas de glob y minimatch | Media | Auditar el lock inicial | Actualizar Vue Test Utils y fijar overrides acotados | npm ci, test, build y audit | Corregido | [Resultado](evidencias/suites-build-audit.log) |
| D12 | Texto de entrega | Marcado HTML y controles no admitidos aceptados con 201 | Media | Enviar los cuatro casos de SE-03 en la base previa | Validación de texto plano en dirección y notas | security.test.js:523–554 | Corregido localmente | [RED](evidencias/taller/red.log) y [GREEN](evidencias/taller/green.log) |

## Limitaciones

Sin medición de cobertura, pruebas de carga o E2E de navegador real. El espía sobre SQLite se complementa con cierre de conexión real en el humo. El ensayo de Docker y el intercambio entre equipos necesitan su propia evidencia. El [ejercicio separado de fechas](mantenimiento.md) y las pruebas de MedApp están fuera del total.
