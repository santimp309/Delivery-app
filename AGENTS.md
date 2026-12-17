# DeliveryApp

Aplicación de pedidos de entrega. El cliente crea y sigue sus pedidos. El operador gestiona el despacho. Conserva la interfaz y el contrato vigente.

## Arquitectura y código

- Node.js 22, ESM, Express 4 y better-sqlite3 en `backend/src/`. `app.js` compone Express sin abrir puertos. `server.js` valida el entorno, migra y escucha.
- `db/` gestiona conexión, migraciones y semilla. Usa `pathToFileURL` en entradas ESM multiplataforma. `models/` contiene las consultas parametrizadas y el mapeo de filas. `services/` decide reglas sin Express, `req` ni `res`. `utils/` contiene validadores puros.
- `controllers/` traduce HTTP y delega. `routes/` declara métodos y permisos. Está prohibido incluir SQL en ambas capas. `middlewares/` concentra JWT, RBAC, límites y errores. Las herramientas locales viven en `backend/scripts/`.
- Vue 3, Vite, Pinia y Vue Router en `frontend/src/`. `services/api.js` usa `fetch`, `stores/` gestiona estado, `session.js` vigila el vencimiento, `router/` protege la navegación y `views/` y `components/` presentan los datos. En `utils/` interpreta SQLite como UTC. Convierte cantidades y precios a números al enviar.
- Funciones cortas, una responsabilidad, constantes descriptivas en lugar de números mágicos, booleanos como `isOwner` o `hasPermission` y condiciones simples. Aísla fixtures, SQLite en memoria, Pinia y almacenamiento simulado en `frontend/tests/setup.js`. Verifica la compatibilidad de Node, módulos nativos, Vite y Vitest antes de actualizar.

## Contrato y flujo OpenCode

1. Lee `docs/dominio.md` y `docs/api.md` antes de tocar un endpoint. Pregunta ante ambigüedades. Respeta métodos, esquemas, códigos y transiciones. Usa 400 para transición inválida, 403 para permisos o propiedad, 409 para correo repetido. Cada cambio de negocio exige actualizar ambos documentos y las pruebas en el mismo cambio.
2. Abre una sesión limpia por módulo (Ctrl+X, N). Usa prompts atómicos con [ROL], [CONTEXTO], [TAREA ATÓMICA], [RESTRICCIONES] y [VERIFICACIÓN]. Divide tareas largas por capa.
3. Sigue **Plan → revisión humana → Build → Test → Git diff → Commit**. Usa Tab para cambiar de modo. Ejecuta `/tdd <regla>` en Build y `/audit-sec` en Plan sin editar. Revisa los fallos y el diff antes del commit por módulo. Registra decisiones y rechazos en `docs/prompts-log.md`.
4. Mantén QA, riesgos, operaciones, checklist y evidencias sincronizados. Distingue resultados locales de ejecuciones en Actions y reconstrucciones de transcripciones.

## Guardrails de Seguridad

- Comprueba el JWT en el servidor y limita `req.user` a `id` y `role`. HS256, emisión y edad máxima de 15 minutos. Exige `JWT_SECRET` externo de al menos 32 caracteres útiles fuera de pruebas. No registres tokens, contraseñas ni archivos de entorno.
- Registro público solo `client`. Rechaza `operator` con 403. Crea operadores con `npm run create-operator` y contraseña por stdin. Conserva bcrypt. Semilla solo explícita en desarrollo o pruebas. Nunca habilites credenciales demo en producción.
- Aplica RBAC en rutas y transiciones. Filtra los listados del cliente y comprueba propiedad antes de leer o modificar un pedido (IDOR). Ignora propietario, estado y total del cuerpo al crear.
- Valida tipos, rangos, campos y estados en el servidor. Parametriza todo dato SQL. Rechaza etiquetas script en texto visible y usa interpolación Vue sin `v-html`. Al expirar, salir o recibir 401 protegido, limpia usuario, token y pedidos. `localStorage` sigue expuesto a XSS.
- Mantén Helmet, CORS por orígenes exactos, JSON de hasta 10 KiB y límite de autenticación por IP (10 intentos en 15 minutos por defecto). Confía en un salto solo detrás del nginx configurado. Usa el manejador central de errores sin exponer trazas. Salud debe consultar SQLite y devolver 503 genérico si falla.
- Nunca versiones secretos, bases, respaldos ni artefactos generados. No desactives o debilites pruebas, Gitleaks, auditorías ni bloqueos de CI.
- Para cambios de seguridad son obligatorias las pruebas de regresión, las dos suites completas, build, humo y controles de la sección siguiente. Registra el asistente empleado, el SHA y las verificaciones pendientes. Un fallo de CI solo acredita bloqueo de merge si lo exige una regla activa aplicable.

## Verificación desde la raíz

```bash
(cd backend && npm ci && npm test && npm audit --audit-level=high)
(cd frontend && npm ci && npm test && npm run build && npm audit --audit-level=high)
node scripts/smoke-local.mjs
node scripts/check-sensitive.mjs
gitleaks git --config .gitleaks.toml --redact --log-opts="--all" .
git diff --check
git diff --cached --check
git status --short
```

Con Docker y entorno válido, añade `docker compose config --quiet` y sigue `docs/operaciones.md`.
