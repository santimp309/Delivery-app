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

---

## 5. Reconstrucción retrospectiva de cinco iteraciones

Las secciones 1 a 4 conservan la bitácora histórica de OpenCode Web. Sus conteos, configuración y versiones describen cada etapa. Para el estado vigente se usa [QA](qa-plan.md). El repositorio no aporta transcripciones completas. Los prompts base y correctivos siguientes son **reconstrucciones retrospectivas**, basadas en esa bitácora y contrastadas con `git log --oneline` y `git show`. Los commits respaldan implementaciones. Las decisiones humanas proceden del relato histórico. Las reglas citadas se consolidaron en la revisión actual.

### I-01 · SQLite y ejecución de migraciones en Windows

**Objetivo.** Poder importar el módulo en pruebas y ejecutar la misma migración desde la terminal.

**Prompt base reconstruido retrospectivamente**

- [ROL] Especialista en Node.js ESM y SQLite.
- [CONTEXTO] Revisa la capa db, los índices de usuarios y la ejecución en Windows.
- [TAREA ATÓMICA] Propón cómo invocar la migración desde la CLI sin ejecutarla al importar.
- [RESTRICCIONES] En Plan, conserva `:memory:` para tests y separa migraciones de seed.
- [VERIFICACIÓN] Identifica qué prueba comprobará tablas, índices y claves foráneas.

**Error y decisión humana.** La comparación directa de rutas falló con separadores de Windows. La dependencia propuesta de better-sqlite3 11 tampoco ofreció el binario del entorno Windows con Node 26 de la bitácora. Se eligió una conversión estándar de rutas y se actualizó la dependencia nativa.

**Prompt correctivo reconstruido retrospectivamente.** En Build, usa `pathToFileURL(process.argv[1]).href` para decidir si se ejecutó el archivo y comprueba la condición en seed y migraciones.

**Corrección, regla y prueba.** La condición incluye una guarda para `argv[1]`. `AGENTS.md` exige entradas ESM portables y comprobar compatibilidad. [db.test.js](../backend/tests/db.test.js) verifica esquema y semilla. No se repitió Windows en esta revisión. [Commit b0b1102](https://github.com/santimp309/delivery-app/commit/b0b11029c0e749c2874e986ab72dd4c2ac0b4707).

### I-02 · Identidad en el middleware JWT

**Objetivo.** Restringir la identidad HTTP a los dos atributos requeridos.

**Prompt base reconstruido retrospectivamente**

- [ROL] Especialista en autenticación Express.
- [CONTEXTO] El JWT identifica usuario y rol. Las pruebas importan app.js sin escuchar un puerto fijo.
- [TAREA ATÓMICA] Diseña el middleware que verifica Bearer y adjunta identidad.
- [RESTRICCIONES] Mantén la firma en el servicio y los errores en el middleware central.
- [VERIFICACIÓN] Prueba 401 y la igualdad exacta de la identidad válida.

**Error y decisión humana.** La verificación pasaba también `iat` y `exp` a `req.user`. La bitácora registra 23 de 24 casos aprobados. Se conservó la aserción estricta para impedir la expansión accidental del contrato interno.

**Prompt correctivo reconstruido retrospectivamente.** Extrae únicamente id y role tras verificar la firma. Conserva los tiempos dentro del token y vuelve a comprobar la ruta protegida.

**Corrección, regla y prueba.** [authMiddleware.js](../backend/src/middlewares/authMiddleware.js) construye la identidad explícita. La regla figura en Guardrails y [API](api.md). [auth.test.js](../backend/tests/auth.test.js) exige igualdad exacta. [Commit 1f44f7d](https://github.com/santimp309/delivery-app/commit/1f44f7de771e92d53f257f098bdf2e592df2084b).

### I-03 · Transiciones y estado de las pruebas

**Objetivo.** Distinguir errores de secuencia de errores de permisos.

**Prompt base reconstruido retrospectivamente**

- [ROL] Responsable de reglas de pedidos.
- [CONTEXTO] Consulta el diagrama de dominio y los códigos del contrato.
- [TAREA ATÓMICA] Propón la comprobación de una transición de estado.
- [RESTRICCIONES] Lógica sin Express, SQL solo en modelos, propiedad antes de validar el destino.
- [VERIFICACIÓN] Contrasta salto de estado, cancelación tardía, rol incorrecto y pedido ajeno.

**Propuesta y decisión humana.** Durante Plan se planteó 409 y control optimista. Se rechazó ese cambio de contrato. Un salto inválido sigue siendo 400. Se identificó además la necesidad de limpiar datos de prueba.

**Prompt correctivo reconstruido retrospectivamente.** Conserva 409 para correo duplicado. Distingue 400 de 403, usa errores con statusCode y prepara fixtures sin pedidos heredados.

**Corrección, regla y prueba.** La inicialización borra pedidos y usuarios antes de crearlos y reinicia pedidos entre casos. La prioridad de autorización se describe en [API](api.md). [orders.test.js](../backend/tests/orders.test.js) verifica las transiciones y los rechazos. [Commit 9ca41e9](https://github.com/santimp309/delivery-app/commit/9ca41e9793898e82a1da0d023b534d45c8420e35).

### I-04 · Persistencia de Pinia en jsdom

**Objetivo.** Reproducir entrada, salida y restauración de sesión en pruebas.

**Prompt base reconstruido retrospectivamente**

- [ROL] Especialista en Vue, Pinia y Vitest.
- [CONTEXTO] Revisa el store de autenticación, los guards y la configuración de Vite.
- [TAREA ATÓMICA] Propón una prueba aislada de restauración de sesión.
- [RESTRICCIONES] Sin llamadas de red, Pinia nueva por caso y lectura tolerante a JSON corrupto.
- [VERIFICACIÓN] Comprueba sesión restaurada, almacenamiento vacío y redirección por rol.

**Error y decisión humana.** El equipo revisó la combinación propuesta Vite 7, plugin 6 y Vitest 3 antes de instalar. Con Node 26 se documentaron 0 de 15 pruebas por el fallo de `localStorage.clear()`. Se decidió aislar el almacenamiento en el entorno de pruebas y mantener la configuración compatible.

**Prompt correctivo reconstruido retrospectivamente.** Añade un mock en memoria en tests/setup.js y regístralo en setupFiles. Conserva la prueba del usuario corrupto y corre el build.

**Corrección, regla y prueba.** [setup.js](../frontend/tests/setup.js) usa Map y [authStore.test.js](../frontend/tests/authStore.test.js) restaura el store. `AGENTS.md` exige comprobar compatibilidad y aislamiento. [Commit 83cfc46](https://github.com/santimp309/delivery-app/commit/83cfc466226d391828af0b7618d7f799554f67da). Vitest cambió después en `cb7a24e`.

### I-05 · Paneles, UTC y estado residual

**Objetivo.** Mostrar horas coherentes en lista y detalle.

**Prompt base reconstruido retrospectivamente**

- [ROL] Ingeniero de frontend Vue.
- [CONTEXTO] SQLite usa `datetime('now')`. Revisa el formateador común y el panel del cliente.
- [TAREA ATÓMICA] Propón una única función para mostrar la hora de un pedido.
- [RESTRICCIONES] Usa la configuración regional es-BO y respeta ISO con zona explícita.
- [VERIFICACIÓN] Compara una hora SQLite y su instante ISO y cubre la ausencia de fecha.

**Error y decisión humana.** Se detectó el riesgo de interpretar como local una hora UTC sin zona. La revisión también señaló cantidades y precios de formularios y un detalle que podía sobrevivir al cambio de sesión.

**Prompt correctivo reconstruido retrospectivamente.** Normaliza solo las fechas SQLite a UTC. En pasos separados convierte los campos numéricos al enviar y limpia la selección al montar cada panel.

**Corrección, regla y prueba.** [Utilidades](../frontend/src/utils/orders.js) y vistas aplican esos cambios. `AGENTS.md` exige UTC, conversión y limpieza. [ordersUtils.test.js](../frontend/tests/ordersUtils.test.js), [orderStore.test.js](../frontend/tests/orderStore.test.js) y [session.test.js](../frontend/tests/session.test.js) aportan regresiones actuales. [Commit 4954237](https://github.com/santimp309/delivery-app/commit/495423709a8cc4ae15fc9458da1d7434db84ba15).

## 6. Intervenciones humanas y decisiones rechazadas

| Decisión registrada | Alternativa descartada | Evidencia disponible |
|---|---|---|
| Separar el trabajo en tandas y sesiones por módulo tras timeouts | Solicitar de una vez entre seis y nueve archivos | Sección 1 y distribución de commits |
| Ejecutar comandos manualmente cuando se agotó la cuota | Consumir peticiones del proveedor para instalar y probar en esa etapa | Sección 1. La política del comando actual permite ejecución autorizada |
| Mantener la prueba estricta de identidad | Aceptar propiedades extra del JWT | I-02 |
| Conservar 400 para secuencia inválida | Introducir 409 para pedidos | I-03 |
| Revisar versiones y simular almacenamiento | Depender de que jsdom proporcione el mismo almacenamiento en todas las máquinas | I-04 |

## 7. Sesión de corrección con Codex

La misión adjunta pidió una revisión integral, con autonomía para editar y ejecutar pruebas. Se usó **OpenAI Codex** en la copia local basada en `e9f4326`. No había ejecutable de OpenCode. Se inspeccionaron documentos, código y commits y se contrastó la guía del estudiante cuando apareció en el directorio. Se consultaron los capítulos 2, 5 y 6 de [MedApp](evidencias/referencia-medapp.log) durante esta corrección.

Se realizó [TDD de salud](evidencias/tdd/README.md), revisión de solo lectura siguiendo `/audit-sec`, restricción del registro, alta local, bloqueo de seed, JWT corto, cierre de sesión, validación de pedidos y pruebas de Vue. Se actualizaron CI, entrega GHCR, configuración de producción y ensayo manual de rollback. Se registró [el timeout al probar en paralelo](evidencias/timeout-paralelo.log) y se verificó en serie sin relajar aserciones. La [simulación de mantenimiento](mantenimiento.md) tiene rama local propia. La revisión humana de esta entrega, ejecución remota y defensa siguen abiertas.

## 8. Taller de Seguridad y CI/CD · 17 de diciembre de 2026

Se utilizó **Codex**. Las secciones históricas conservan su atribución. Los bloques siguientes resumen la consigna y las decisiones de esta sesión, sin atribuir a OpenCode ninguna ejecución.

- [ROL] Ingeniería DevSecOps y AppSec para DeliveryApp.
- [CONTEXTO] Se revisaron contrato, dominio, pruebas, matriz, Docker y CI sobre `0e4a1e7`. La línea base local pasó 152 pruebas de backend y 49 de frontend.
- [TAREA ATÓMICA] Revisar el recorrido de la entrada de pedidos hasta SQLite y Vue en modo de solo lectura. Contrastar los controles existentes con la rúbrica.
- [RESTRICCIONES] Conservar el trabajo local, las notas opcionales, la interfaz y las pruebas. Sin push, merge ni publicación. Mantener separados los resultados locales y remotos.
- [VERIFICACIÓN] Comparar el código con los casos SE-01 a SE-03 y salud. Revisar permisos de CI y requisitos del ensayo de recuperación.

**Plan y revisión humana.** El responsable aprobó los módulos A a E después de la planificación. Luego se ejecutó `git fetch origin --no-tags --quiet` con éxito. La referencia remota seguía en `e9f4326`, un commit detrás de la base local. Se abrió `test/security-gate-regression` desde esa base. Se descartaron reescribir salud, duplicar workflows, eliminar riesgos adicionales o debilitar controles para provocar un fallo. Se eligió probar primero una carencia real de validación.

**Implementación y verificación por módulo.** Cada fila resume una tarea acotada del plan aprobado. Los commits permiten contrastar los cambios y los [registros del taller](evidencias/taller/README.md) documentan los resultados.

| Módulo | Decisión y restricción | Comprobación |
|---|---|---|
| A · Contexto | Reutilizar el prompt, distinguir riesgo residual de hallazgo y documentar el asistente | `b5ea573`, revisión en solo lectura sobre `0e4a1e7` y consulta a la API pública de GitHub |
| B · Seguridad | Escribir primero las regresiones. Aplicar texto plano solo a dirección y notas. Conservar `null`, límites, escape Vue y códigos | `171a897` RED con cuatro fallos de validación. `2f82064` GREEN sin cambiar aserciones. Las 201 pruebas originales siguen presentes |
| C · CI/CD | Reusar el workflow manual desde el PR después de Docker, con permisos de lectura. Mantener los tres requisitos de publicación | `d7d2b5f`, actionlint, comprobación del selector y prueba de índice aislado. El fallo de backend se distingue de un fallo del Security Gate y del bloqueo de merge |
| D · Operaciones | Simular 503 únicamente en nginx en el proyecto efímero. Verificar la persistencia antes de restaurar una copia y recuperar un pedido cancelado | `2a3cf10`, sintaxis Bash, configuración Compose y recuperación real con SQLite local. Falta ejecutar el ensayo Docker en un runner |
| E · QA | Repetir instalaciones limpias en serie y revisar el diff. No sustituir registros previos por resultados de esta sesión | 166 pruebas backend y 49 frontend, build y auditorías correctos. Envíos, PR, merge, etiquetas, imágenes y ejecuciones remotas pendientes |
