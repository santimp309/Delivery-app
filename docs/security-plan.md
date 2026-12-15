# Plan de Seguridad — DeliveryApp

Documento de auditoría, hardening y verificación automatizada del backend
(Node.js + Express + better-sqlite3).

## 1. Resumen ejecutivo

DeliveryApp expone una API REST con autenticación JWT, dos roles (`client` y
`operator`) y pedidos persistidos en SQLite. La auditoría identificó **8 amenazas
concretas** sobre la superficie actual. Este plan define para cada una el vector
de ataque, el componente afectado, su severidad, la mitigación aplicada y la
prueba automatizada que la verifica. Al cierre del plan, todas las amenazas de
severidad Alta o Media-Alta quedan mitigadas o verificadas, y los riesgos
residuales se registran explícitamente en la sección 7.

## 2. Alcance y metodología

- **Alcance:** `backend/src/` completo (`app.js`, `server.js`, `middlewares/`,
  `services/`, `models/`, `controllers/`, `routes/`, `db/`, `utils/`),
  `backend/.env.example` y contratos de `docs/api.md` y `docs/dominio.md`.
- **Fuera de alcance:** frontend Vue, infraestructura de despliegue, cifrado en
  reposo del archivo SQLite.
- **Metodología:** revisión manual de código orientada a OWASP API Security
  Top 10 (API1 BOLA/IDOR, API2 Broken Authentication, API4 Resource Consumption,
  API5 BFLA, API8 Misconfiguration) y OWASP Top 10 (A01, A03, A05, A07, A09),
  con clasificación cualitativa de severidad y trazabilidad a pruebas.

## 3. Superficie de ataque

| Endpoint | Autenticación | Roles | Datos sensibles |
|---|---|---|---|
| `GET /api/health` | Pública | — | Estado de la base |
| `POST /api/auth/register` | Pública | — | Credenciales, emisión de JWT |
| `POST /api/auth/login` | Pública | — | Credenciales, emisión de JWT |
| `POST /api/orders` | JWT | `client` | Pedidos |
| `GET /api/orders` | JWT | `client`, `operator` | Pedidos propios / todos |
| `GET /api/orders/:id` | JWT | `client`, `operator` | Pedido por ID |
| `PATCH /api/orders/:id/status` | JWT | `client`, `operator` | Transiciones de estado |

Activos a proteger: credenciales (`password_hash` bcrypt), JWT, pedidos y su
propiedad (`orders.user_id`), direcciones de entrega y notas del cliente.

## 4. Escala de severidad

| Nivel | Criterio |
|---|---|
| **Alta** | Compromete confidencialidad o integridad de datos de otros usuarios, o permite control total del sistema/identidad. |
| **Media-Alta** | Facilita toma de cuentas o abuso sostenido de un recurso crítico. |
| **Media** | Degrada disponibilidad, expone información parcial o es prerequisito de ataques encadenados. |
| **Baja** | Impacto limitado o requiere condiciones muy específicas. |

## 5. Modelo de amenazas

### 5.1 Tabla resumen

| ID | Amenaza | Vector de ataque | Componente afectado | Severidad / impacto | Mitigación aplicada | Cómo se verifica |
|---|---|---|---|---|---|---|
| T-01 | IDOR / acceso horizontal indebido | `client` B consulta o cambia el estado de `/api/orders/:id` de A adivinando IDs secuenciales | `orderService.assertOwnership`, `orderModel.findById` | **Alta** — lectura y modificación de pedidos ajenos | `403` si `role === 'client' && order.user_id !== user.id`; `operator` conserva acceso global | Tests anti-IDOR: `GET`/`PATCH` de B sobre pedido de A → 403; `operator` → 200 |
| T-02 | Escalación de privilegios vertical | `client` invoca transiciones exclusivas de `operator`; `operator` crea pedidos | `authMiddleware.authorize`, `orderService` (`ROLE_TARGET_STATUSES`, `TRANSITIONS`) | **Alta** — control del ciclo de vida de cualquier pedido | Autorización por ruta + doble validación de rol y máquina de estados en el servicio | Tests de escalación: `client` confirmando/delivering → 403; `operator` creando pedido → 403 |
| T-03 | Manipulación, expiración o secreto débil de JWT | Alterar payload (`role`/`id`), reutilizar token vencido, forzar `alg: none`/otro algoritmo, adivinar secreto | `authService.signToken/verifyToken`, `server.js`, `envValidators.js` | **Alta** — suplantación de identidad y de rol | Firma y verificación fijadas a `HS256` (`algorithms: ['HS256']`), expiración `1d`, `JWT_SECRET` ≥ 32 caracteres validado al arranque fuera de `NODE_ENV=test` | Tests JWT: payload alterado, expirado, `alg: none`, otro secreto y formato inválido → 401; tests de `assertValidJwtSecret` |
| T-04 | Fuerza bruta en autenticación | Diccionario / credential stuffing contra `/api/auth/login` y `/api/auth/register` | `rateLimitMiddleware.js` montado en `/api/auth` | **Media-Alta** — toma de cuentas y agotamiento de CPU por bcrypt | `express-rate-limit` por IP: 10 intentos / 15 min (configurable por `AUTH_RATE_LIMIT_MAX` y `AUTH_RATE_LIMIT_WINDOW_MS`), respuesta `429` en formato `{ error }` | Test con app de límite bajo (`limit: 2`): la 3.ª petición → 429 + cabeceras `RateLimit` |
| T-05 | Cabeceras HTTP inseguras y CORS permisivo | Sniffing de MIME, clickjacking, scripts inline ante XSS; origen malicioso consumiendo la API | `app.js` (antes `cors()` abierto y sin `helmet`) | **Media** — exposición en navegador | `helmet()` y allowlist de orígenes vía `CORS_ORIGIN`; fallback dev `http://localhost:5173`; en producción sin `CORS_ORIGIN` no se emiten cabeceras CORS | Tests: sin `X-Powered-By`, con CSP/`nosniff`/`X-Frame-Options`; origen no permitido sin `Access-Control-Allow-Origin` |
| T-06 | Denegación de servicio por payloads gigantes | `POST` con JSON de megabytes | `express.json()` en `app.js` | **Media** — agotamiento de memoria/CPU | Límite `10kb` en `express.json({ limit })` → `413` con mensaje genérico | Test: body > 10kb → 413 `{ error }` sin detalles del parser |
| T-07 | Inyección SQL | Payloads en `email`/`password` de login, `?status=` o `:id` | `userModel`, `orderModel`, validadores de `orderService` | **Alta** — bypass de autenticación, fuga o corrupción de datos | Consultas 100 % parametrizadas (`?` + `better-sqlite3`), allowlist de estados y parseo numérico de IDs | Tests: `' OR '1'='1` en login → 401; `?status=` inyectado → 400; `:id` no numérico → 404; tabla `users` intacta |
| T-08 | Fuga de información en errores | Forzar excepciones para leer `stack`, rutas o mensajes de SQLite | `errorMiddleware.js` | **Media** — divulgación de estructura interna | `500` genérico (`Error interno del servidor`); `413`/`400` mapeados sin detalle del parser; el error completo solo va a `console.error` | Tests: error interno simulado → 500 sin `stack`/`SQLITE`; JSON malformado → 400 genérico |

### 5.2 Detalle por amenaza

**T-01 — IDOR horizontal.** `GET /api/orders/:id` y `PATCH /api/orders/:id/status`
reciben un ID controlado por el usuario. Sin control de propiedad, un cliente
podría leer direcciones y notas de otros. `assertOwnership` se ejecuta antes de
cualquier transición y distingue `client` (solo dueño) de `operator` (global).
Queda cubierto además por los tests funcionales existentes de `orders.test.js`.

**T-02 — Escalación vertical.** Hay dos barreras independientes: `authorize(...)`
en `orderRoutes.js` (403 por rol de ruta) y `assertRoleCanSetStatus` +
`assertTransitionAllowed` en `orderService.js` (403/400 por transición). Un
`client` autenticado no puede confirmar pedidos ni aunque conozca el ID.

**T-03 — JWT.** El token transporta `{ id, role }`; su integridad depende del
secreto. Se fija `HS256` explícitamente en firma y verificación para impedir
`alg: none` y confusión de algoritmos. `assertValidJwtSecret` detiene el arranque
del servidor si el secreto falta o es débil (salvo `NODE_ENV=test`, donde los
tests usan un secreto propio vía `vi.stubEnv`).

**T-04 — Fuerza bruta.** El limitador se monta solo sobre `/api/auth/*` para no
afectar el tráfico de pedidos. En `NODE_ENV=test` se omite por defecto para no
interferir con las suites existentes; se activa cuando se pasa un límite
explícito o se define `AUTH_RATE_LIMIT_MAX`, lo que permite probar el `429`.

**T-05 — Cabeceras y CORS.** `helmet()` elimina `X-Powered-By` y agrega CSP,
`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, entre otras. CORS
se restringe a los orígenes de `CORS_ORIGIN` (lista separada por comas); en
desarrollo, sin variable, solo se permite el origen de Vite (`localhost:5173`);
en producción sin variable no se habilita CORS cruzado.

**T-06 — Payloads gigantes.** El límite de `10kb` es holgado para el dominio
(máximo 20 ítems, dirección de 200 y notas de 500 caracteres) y corta cuerpos
abusivos antes de llegar a controladores o SQLite.

**T-07 — Inyección SQL.** No se interpola entrada en SQL: los modelos usan
sentencias preparadas con parámetros. Los filtros de estado se validan contra la
allowlist `VALID_STATUSES` y los IDs se convierten con `Number()` y se exigen
enteros positivos antes de tocar la base.

**T-08 — Fugas en errores.** El manejador central responde `{ error }`:
mensajes de dominio (< 500) tal cual; cualquier `5xx` (incluidos errores de
SQLite sin `statusCode`) se colapsa a un mensaje genérico. Los errores del
parser se normalizan a mensajes propios.

## 6. Controles de hardening implementados

| Control | Archivo | Detalle |
|---|---|---|
| Cabeceras de seguridad | `backend/src/app.js` | `helmet()` antes de rutas |
| CORS por allowlist | `backend/src/app.js`, `backend/src/utils/envValidators.js` | `CORS_ORIGIN` (lista por comas) + fallback seguro |
| Límite de body JSON | `backend/src/app.js` | `express.json({ limit: '10kb' })` |
| Rate limiting de auth | `backend/src/middlewares/rateLimitMiddleware.js` | `createAuthRateLimiter()`, `429` JSON, draft-7 |
| Validación de `JWT_SECRET` | `backend/src/utils/envValidators.js`, `backend/src/server.js` | ≥ 32 caracteres, falla el arranque fuera de test |
| Fijación de algoritmo JWT | `backend/src/services/authService.js` | `HS256` en firma y verificación |
| Errores sin detalle interno | `backend/src/middlewares/errorMiddleware.js` | `413`/`400` mapeados; `5xx` genérico |
| Variables documentadas | `backend/.env.example` | `CORS_ORIGIN`, `AUTH_RATE_LIMIT_*`, `JWT_SECRET` |

## 7. Riesgos residuales

| ID | Riesgo | Justificación / estado | Recomendación |
|---|---|---|---|
| R-01 | Auto-registro con `role: "operator"` en `POST /api/auth/register` | Es contrato vigente de `docs/api.md` y las suites actuales dependen de él | Aprovisionar operadores por canal administrativo y restringir el rol en una iteración con cambio de contrato |
| R-02 | Rate limiter en memoria por proceso | `express-rate-limit` usa store en memoria; no se comparte entre instancias | Usar store distribuido (Redis) al desplegar más de una instancia |
| R-03 | JWT sin revocación ni refresh | Expiración fija de `1d`; un token robado es válido hasta vencer | Añadir refresh tokens / lista de revocación si el dominio lo requiere |
| R-04 | Enumeración de usuarios por tiempos en login | `bcrypt.compareSync` solo corre si el email existe | Comparar siempre contra un hash dummy cuando el usuario no exista |
| R-05 | Ausencia de registro de eventos de seguridad | No hay log de logins fallidos más allá del limitador | Incorporar logging estructurado de eventos de autenticación |
| R-06 | SQLite sin cifrado en reposo | Fuera de alcance de esta etapa | Evaluar SQLCipher o cifrado del volumen en despliegue |

## 8. Matriz de trazabilidad amenaza → prueba

| Amenaza | Bloque de prueba en `backend/tests/security.test.js` | Aserción principal |
|---|---|---|
| T-01 | `Anti-IDOR en pedidos` | `403` al leer/cambiar pedido ajeno; `200` para `operator` |
| T-02 | `Escalación de privilegios vertical (roles)` | `403` en transiciones/acciones fuera de rol |
| T-03 | `JWT manipulado, expirado o con algoritmo inválido` + `Validación de JWT_SECRET al arranque` | `401` en cada token inválido; validador lanza con secreto ausente/corto |
| T-04 | `Rate limiting en /api/auth` | `429` con `{ error }` y cabeceras `RateLimit` |
| T-05 | `Cabeceras de seguridad (helmet)` + `CORS restringido` | Cabeceras presentes; origen no permitido sin `Access-Control-Allow-Origin` |
| T-06 | `Límite de tamaño del body (DoS)` | `413` genérico |
| T-07 | `Inyección SQL` | Sin bypass (`401`), filtros `400`, IDs `404`, datos intactos |
| T-08 | `No fuga de información en errores` | `500` genérico sin `stack` ni `SQLITE`; `400` genérico |

## 9. Verificación

```bash
cd backend && npm install helmet express-rate-limit
cd backend && npm test
cd backend && npx vitest run tests/security.test.js
cd frontend && npm test && npm run build
```

Criterio de aceptación: `auth.test.js`, `orders.test.js`, `db.test.js` y
`security.test.js` en verde, y el build del frontend sin errores.
