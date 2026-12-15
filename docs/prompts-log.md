# Registro de Prompts, Errores y Ajustes (`prompts-log.md`)

**Proyecto:** DeliveryApp (`delivery-app`)  
**Herramienta:** OpenCode Web  
**Metodología:** Desarrollo modular con ciclo *Plan → Build → Test → Commit* usando sesiones limpias por módulo y el Kit de Contexto (`AGENTS.md`, `docs/dominio.md`, `docs/api.md`).

---

## 1. Ajustes transversales al flujo de prompting

Durante el desarrollo se detectaron dos fricciones recurrentes con el agente y la API gratuita que obligaron a ajustar la estructura de los prompts:

| Problema detectado | Causa | Ajuste aplicado en los prompts |
| :--- | :--- | :--- |
| `Provider response headers timed out after 300000ms` y estados de *thinking* bloqueados. | Solicitar la generación completa de un módulo (6–9 archivos) en un solo turno saturaba la respuesta del modelo. | Dividir la fase `Build` en **2 tandas cortas** (primero capa de datos/servicios, luego rutas/vistas/tests) y abrir una sesión nueva (`/new`) al iniciar cada módulo. |
| Agotamiento rápido de cuota diaria (`limit: 20` en `gemini-3.8-flash` Free Tier). | El agente consumía peticiones internas ejecutando `npm install`, `npm test` y `git` por su cuenta. | Agregar en `[RESTRICCIONES]`: *"No ejecutes comandos de terminal (`npm`, `vitest`, `git`); solo crea o edita los archivos y yo los ejecuto manualmente"*. |

---

## 2. Bitácora por módulo

### Módulo 1 — Estructura base del backend y SQLite (`backend/src/db/`)
* **Prompt base:** Diseño en modo `Plan` de `connection.js` (soporte `:memory:`), `migrations.js`, `seed.js` idempotente y `db.test.js`.
* **Errores y ajustes:**
  1. **Compatibilidad CLI en Windows (ESM):** Comparar rutas directamente en `migrations.js` y `seed.js` falla en Windows por las barras invertidas (`\`). Se indicó usar `pathToFileURL(process.argv[1]).href === import.meta.url`.
  2. **Archivo `.gitignore`:** Se añadió explícitamente la regla de ignorar `node_modules/`, `.env` y `*.db*` para evitar versionar bases locales.
  3. **Fallo de compilación nativa (`node-gyp`):** El `package.json` generado fijó `better-sqlite3@^11.8.1`, que carece de binarios precompilados para **Node.js v26.15.0** en Windows y falló buscando Visual Studio C++ Build Tools. Se actualizó manualmente a `better-sqlite3@13.2.0` (`npm install better-sqlite3@latest`).
* **Resultado:** `tests/db.test.js` → **7/7 tests en verde**.

---

### Módulo 2 — Autenticación JWT y base Express
* **Prompt base:** Diseño e implementación de `userModel`, `authService`, `authMiddleware`, `errorMiddleware`, `authController`, `authRoutes`, `app.js`, `server.js` y `auth.test.js`.
* **Errores y ajustes:**
  1. **Desacoplamiento de arranque y tests:** Se pidió separar `app.js` (exporta Express sin `app.listen()`) de `server.js` (corre migraciones y levanta el puerto), y respaldar `JWT_SECRET` únicamente en `NODE_ENV === 'test'`.
  2. **Fallo en `auth.test.js` (23/24 aprobados):** `authMiddleware.js` asignaba el payload completo de `verifyToken(token)` a `req.user`, incluyendo `iat` y `exp`, lo que rompió la aserción estricta `toEqual({ id, role })`. Se ajustó `authenticate` para desestructurar solo `const { id, role } = verifyToken(token); req.user = { id, role };`.
* **Resultado:** `db.test.js` + `auth.test.js` → **24/24 tests en verde**.

---

### Módulo 3 — Gestión de Pedidos y Máquina de Estados
* **Prompt base:** Diseño e implementación de `orderModel`, `orderService` (cálculo de `total_amount`, anti-IDOR y matriz de transiciones por rol), `orderController`, `orderRoutes` y `orders.test.js`.
* **Errores y ajustes:**
  1. **Alineación de códigos HTTP (`400` vs `409`):** En la fase `Plan`, el agente sugirió evaluar `409 Conflict` o concurrencia optimista para transiciones inválidas. Se rechazó esa desviación y se mantuvo **`400 Bad Request`** para cumplir estrictamente el contrato de `docs/api.md` (reservando `409` solo para email duplicado).
  2. **Manejo genérico de errores:** Se verificó que `errorMiddleware.js` procesara `OrderError` mediante `error.statusCode` sin acoplarse solo a `AuthError`.
  3. **Aislamiento de fixtures:** Se aseguró limpieza previa de `orders` y `users` en `beforeAll` de `orders.test.js`.
* **Resultado:** Suite completa del backend (`db.test.js`, `auth.test.js`, `orders.test.js`) en verde.

---

### Módulo 4 — Base del Frontend y Autenticación (Vue 3 + Vite + Pinia)
* **Prompt base:** Creación de `frontend/` con `api.js`, `authService.js`, `authStore.js`, `router/index.js` con guards por rol, vistas de Login/Registro y dashboards placeholder.
* **Errores y ajustes:**
  1. **Compatibilidad de dependencias:** En el `Plan` el agente propuso `vite@^7.0.0` y `@vitejs/plugin-vue@^6.0.0` junto a `vitest@^3.0.0`. Se ajustó a `vite@^6.0.0` y `@vitejs/plugin-vue@^5.2.0`, además de añadir lectura segura de `localStorage` con `try/catch` en `authStore.js`.
  2. **Fallo masivo en tests de `jsdom` (0/15 aprobados):** Con Node 26 + Vitest + `jsdom`, `localStorage.clear()` lanzó `TypeError: Cannot read properties of undefined (reading 'clear')`. Se creó un prompt correctivo enfocado para agregar `frontend/tests/setup.js` con un mock en memoria de `globalThis.localStorage` y registrarlo en `vite.config.js` (`setupFiles`).
* **Resultado:** `authStore.test.js` + `router.test.js` → **15/15 tests en verde** y `vite build` exitoso.

---

### Módulo 5 — Paneles de Pedidos (Cliente y Operador)
* **Prompt base:** Implementación de `orderService.js`, `orderStore.js`, `utils/orders.js`, `OrderStatusBadge.vue`, `OrderDetailPanel.vue`, `ClientDashboardView.vue`, `OperatorDashboardView.vue` y `orderStore.test.js`.
* **Errores y ajustes:**
  1. **Formato de fechas de SQLite:** SQLite guarda `datetime('now')` en UTC sin separador `T` ni sufijo `Z`. Se indicó normalizar la cadena (`${value.replace(' ', 'T')}Z`) en `formatDate` para mostrar correctamente la hora local.
  2. **Tipos numéricos y estado residual:** Se aseguró la conversión explícita con `Number(...)` para `quantity` y `unit_price` antes de enviar el formulario de pedido, y limpiar `selectedOrder` en `onMounted` de ambos dashboards para evitar arrastrar detalles abiertos al cambiar de sesión.
* **Resultado:** Suite completa del frontend (`authStore.test.js`, `router.test.js`, `orderStore.test.js`) en verde y compilación limpia con `npm run build`.

---

## 3. Parte 2

### Paso 2.1 — TDD y QA
* **Comando `/tdd`:** se creó `.opencode/commands/tdd.md` para guiar al agente en el ciclo **Red → Green → Refactor** (primero un test que falla, luego el código mínimo que lo hace pasar y por último la limpieza sin romper la suite).
* **Reglas de negocio:** se agregaron validaciones sobre los pedidos (límite de ítems por pedido y longitudes máximas de campos), cubiertas con tests antes de su implementación.
* **Documentación:** se consolidó la estrategia de pruebas en `docs/qa-plan.md` (pirámide de pruebas, inventario de suites de backend y frontend y criterios de humo).

### Paso 2.2 — Seguridad y Hardening
* **Modelo de amenazas:** auditoría de **8 amenazas** documentada en `docs/security-plan.md`, con escala de severidad y mitigaciones por cada una.
* **Endurecimiento del backend:**
  - `helmet` para cabeceras de seguridad.
  - CORS restringido a los orígenes configurados en `CORS_ORIGIN`.
  - Límite de tamaño de payload en JSON.
  - `express-rate-limit` sobre las rutas de autenticación.
  - Validación de arranque de `JWT_SECRET` con longitud **≥ 32 caracteres**.
* **Verificación:** se agregó la suite `backend/tests/security.test.js` para cubrir estos controles.

### Paso 2.3 — Docker y CI/CD
* **Imágenes multi-etapa:** Dockerfiles para backend y frontend. En el backend, `better-sqlite3` se compila en la etapa `deps` (con `python3`, `make` y `g++`) y solo `node_modules` de producción pasa a la etapa final.
* **Usuario no-root:** el backend corre como `node` y el frontend como `nginx` sobre `nginx:alpine`.
* **Orquestación:** `docker-compose.yml` con healthchecks, volumen persistente `delivery_data` y variables inyectadas desde `.env`.
* **Operaciones:** `docs/operaciones.md` con topología, variables, despliegue, respaldos y runbook.
* **CI/CD:** workflow de GitHub Actions (`.github/workflows/ci.yml`) con los jobs `backend-tests`, `frontend-tests`, `security-gate` y `docker-build`.
* **Ajuste de dependencias:** se actualizó `vitest` para eliminar hallazgos de seguridad y que el `security-gate` (`npm audit --audit-level=high`) pase en verde.

---

## 4. Conclusiones y aprendizajes clave

1. **Planificar antes de construir evita retrabajo:** Revisar el diseño en modo `Plan` permitió detectar a tiempo inconsistencias de contrato (`400` vs `409`), versiones incompatibles de Vite/Vitest y detalles de Windows antes de escribir una sola línea de código.
2. **Prompts acotados y tandas cortas:** Dividir implementaciones grandes y delegar los comandos de terminal al desarrollador redujo timeouts, ahorró cuota de API y mantuvo el control sobre cada verificación.
3. **Las pruebas automatizadas validan a la IA:** Errores sutiles que a simple vista pasan desapercibidos —como exponer `iat`/`exp` en `req.user` o la incompatibilidad de `localStorage` en Node 26— fueron detectados de inmediato por Vitest y Supertest antes de pasar al siguiente módulo.