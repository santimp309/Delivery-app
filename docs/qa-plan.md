# Plan de Aseguramiento de Calidad (QA) — DeliveryApp

## 1. Propósito y alcance

Este plan define cómo se asegura la calidad de DeliveryApp: API en Node.js + Express + better-sqlite3 (`backend/`) y SPA en Vue 3 + Vite + Pinia (`frontend/`).

- **Cubre**: pruebas automatizadas de backend y frontend, flujo TDD, criterios de aceptación y estrategia de regresión.
- **No cubre**: infraestructura de despliegue, monitoreo en producción ni pruebas de carga.
- **Principios**: desarrollo guiado por pruebas (TDD), separación de capas según `AGENTS.md` y contrato de API como fuente de verdad (`docs/api.md`).

## 2. Estrategia general y pirámide de pruebas

La pirámide prioriza muchas pruebas unitarias rápidas, menos pruebas de integración y pocas de humo end-to-end.

### 2.1 Unitarias (base)

Prueban una pieza aislada, con dependencias externas simuladas o en memoria:

- Servicios de negocio puros (validaciones, cálculo de totales, máquina de estados) sin `req`/`res` de Express.
- Stores de Pinia con servicios HTTP mockeados (`vi.mock`).
- Guards de navegación del router.
- Capa de datos con SQLite `:memory:` (migraciones, constraints, semilla).

### 2.2 Integración (medio)

Prueban la API HTTP completa contra la app real con SQLite en memoria (`NODE_ENV=test` fuerza `:memory:` en `backend/src/db/connection.js`), usando Supertest:

- Contratos de request/response de cada endpoint de `docs/api.md`.
- Autenticación JWT, autorización por rol y control anti-IDOR.
- Transiciones de estado válidas e inválidas y códigos HTTP (400/401/403/404/409).

### 2.3 Humo (cima)

Verificación mínima de que el sistema arranca y responde tras un cambio o despliegue:

- `GET /api/health` responde `200` con `{ status: "ok", database: "connected" }`.
- Login con usuarios semilla (`npm run seed`).
- Creación de un pedido básico y consulta del listado.
- `cd frontend && npm run build` termina sin errores.

Estado actual: no existe aún una suite automática de humo; es una brecha conocida (ver 3.3).

## 3. Inventario de suites actuales

### 3.1 Backend (`backend/tests/`, Vitest + Supertest)

| Archivo | Tipo | Cobertura funcional | Casos |
|---|---|---|---|
| `auth.test.js` | Integración + unitaria de middleware | Registro, login, middleware `authenticate`/`authorize` (JWT y roles) | 17 |
| `orders.test.js` | Integración | `POST`/`GET`/`GET :id`/`PATCH status` de pedidos: validaciones, cálculo de total, anti-IDOR, máquina de estados, permisos, 400/401/403/404 | 43 |
| `db.test.js` | Unitaria (capa de datos) | Migraciones, constraints (`role`, email único, `total_amount > 0`, status, FK) y seed idempotente | 7 |

### 3.2 Frontend (`frontend/tests/`, Vitest + jsdom)

| Archivo | Tipo | Cobertura funcional | Casos |
|---|---|---|---|
| `orderStore.test.js` | Unitaria (Pinia) | Estado inicial, listado con filtro, detalle, creación, cambio de estado y manejo de errores | 13 |
| `authStore.test.js` | Unitaria (Pinia) | Login/logout, restauración desde `localStorage`, usuario corrupto, roles | 7 |
| `router.test.js` | Unitaria (guards) | Redirección por sesión/rol y conservación de `redirect` | 8 |
| `setup.js` | Infraestructura | Mock de `localStorage` para jsdom | — |

**Total actual: 95 casos automatizados** (67 backend + 28 frontend).

### 3.3 Brechas identificadas

- Sin prueba del endpoint `GET /api/health` (candidata a suite de humo).
- Sin medición de cobertura (`vitest run --coverage`).
- Sin pruebas E2E de la interfaz (navegador).
- Sin pipeline de CI documentado que ejecute ambas suites.

## 4. Comandos de ejecución

```bash
# Suites completas por capa
cd backend && npm test          # vitest run
cd frontend && npm test         # vitest run

# Build del frontend (verificación de humo)
cd frontend && npm run build

# Ejecución dirigida de un archivo o patrón (fase RED/GREEN)
cd backend && npx vitest run tests/orders.test.js -t "<patrón del test>"

# Datos semilla / migraciones
cd backend && npm run migrate
cd backend && npm run seed
```

Nota: en entorno de pruebas la base de datos es SQLite en memoria, por lo que cada ejecución parte de cero y no requiere limpieza manual del archivo `delivery.db`.

## 5. Convenciones para escribir tests

- Estructura **Arrange–Act–Assert** (preparar datos, ejecutar, verificar).
- Nombres descriptivos en español: `it('devuelve 400 cuando la dirección está vacía')`.
- Datos de prueba como constantes reutilizables (`VALID_ORDER`, `CLIENT_A`, `EXPECTED_TOTAL`, `NON_EXISTENT_ID`).
- Aislamiento entre casos con `beforeEach` (borrado de tablas, Pinia nueva, `localStorage.clear()`); nunca depender del orden de ejecución.
- Un test = un comportamiento; aserciones sobre código HTTP y forma del JSON (`toHaveProperty('error')`).
- No usar `skip`/`todo` para dejar casos pendientes; todo test pendiente debe resolverse o eliminarse con justificación.

## 6. Flujo TDD y comando `/tdd`

Todo requisito nuevo o corrección de bug sigue el ciclo estricto:

1. **RED**: escribir solo los tests que fallan y detenerse para confirmar el fallo con `npm test`.
2. **GREEN**: escribir el código mínimo de producción sin modificar los tests.
3. **REFACTOR**: limpiar y refactorizar manteniendo las pruebas en verde y respetando la separación de capas.

El comando reutilizable `/tdd $ARGUMENTS` (`.opencode/commands/tdd.md`) fuerza el ciclo con pausas explícitas en cada fase y espera la confirmación del desarrollador antes de avanzar.

## 7. Criterios de aceptación (Definition of Done)

Un cambio se considera terminado cuando:

- [ ] El test nuevo falló antes de implementar (RED demostrado) y pasa después (GREEN).
- [ ] Las suites completas de backend y frontend están en verde.
- [ ] Se cubren casos de borde: valor límite permitido y límite + 1 rechazado.
- [ ] El contrato de `docs/api.md` se mantiene (o se actualiza junto al código) y `docs/dominio.md` refleja la regla si cambia.
- [ ] Sin números mágicos; constantes nombradas para límites y mensajes de error.
- [ ] Se respeta la separación de capas de `AGENTS.md` (SQL solo en `models/`, lógica en `services/`, HTTP en `controllers/`/`routes/`).
- [ ] `cd frontend && npm run build` sin errores si se tocó el frontend.

## 8. Estrategia de regresión

1. **Durante TDD**: ejecutar la suite dirigida del área afectada en cada fase (RED/GREEN/REFACTOR).
2. **Antes de cada PR/commit**: suites completas de backend y frontend.
3. **Antes de una entrega**: build del frontend + checklist de humo (health, login semilla, crear/consultar pedido).
4. **Contrato de API**: `orders.test.js` y `auth.test.js` actúan como golden master; ninguna regla nueva puede romperlos.
5. **Base de datos**: `db.test.js` protege constraints de esquema ante cambios de migraciones.
6. **Bugs**: todo defecto corregido nace con un test de regresión que lo reproduce, y ese test se agrega al inventario de la sección 3.

## 9. Gestión de defectos

- Cada defecto encontrado se documenta con: pasos para reproducir, resultado esperado vs obtenido y severidad.
- La corrección sigue el flujo TDD: primero el test que reproduce el fallo (RED), luego el arreglo mínimo (GREEN) y limpieza (REFACTOR).
- Severidades sugeridas: **crítica** (rompe contrato API o seguridad/permisos), **alta** (regla de negocio incorrecta), **media** (validación incompleta), **baja** (UI/textos).

## 10. Riesgos y deuda técnica

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Sin cobertura medida | Ramas muertas o sin probar | Adoptar `vitest run --coverage` y fijar umbral en CI |
| Sin E2E de UI | Regresiones visuales/flujo | Evaluar Playwright sobre build local |
| Sin CI | Verificación manual | Automatizar `npm test` de ambas capas en el pipeline |
| Prueba de humo inexistente | Fallos de arranque no detectados | Agregar suite mínima sobre `/api/health` |
| Duplicación de helpers entre suites de backend | Mantenimiento | Extraer utilidades de test compartidas si crece |

## 11. Revisión y mantenimiento del plan

- Actualizar el inventario (sección 3) cada vez que se agregue una suite.
- Revisar el plan al cierre de cada iteración o ante cambios de stack.
- Este documento vive en `docs/qa-plan.md` y es la referencia para el comando `/tdd`.
