---
description: Ejecutar Red, Green y Refactor para una regla de DeliveryApp
agent: build
---

Implementa una sola regla mediante TDD. El requisito es **$ARGUMENTS**. Si falta o es ambiguo, solicita el comportamiento observable antes de editar.

Lee AGENTS.md, docs/dominio.md, docs/api.md y docs/qa-plan.md. Identifica la capa afectada, su suite y el criterio de aceptación aprobado en Plan. Trabaja con SQLite en memoria o mocks aislados.

1. **RED**. Modifica únicamente pruebas. Añade un caso que falle por el requisito, con preparación, acción y aserción. Ejecuta desde el paquete afectado `npm test -- tests/<archivo>.test.js`. Conserva comando, salida y código de retorno. Si pasa, revisa la prueba. Si falla la infraestructura, corrígela por separado y repite. Verifica el fallo esperado antes de avanzar.
2. **GREEN**. Implementa el mínimo cambio en la capa correcta. Repite exactamente la prueba y registra la salida. Continúa solo si pasa.
3. **REFACTOR**. Mejora nombres, constantes y responsabilidades. Conserva intactas las aserciones de RED. Actualiza contrato, dominio, QA y bitácora según corresponda. Ejecuta desde la raíz `(cd backend && npm test)` y `(cd frontend && npm test && npm run build)`. Registra resultados y verifica `git diff --check` y `git diff`.

Respeta los puntos de revisión acordados con la persona responsable. Si se solicitó ejecución manual, entrega en cada fase el comando y espera su resultado real. Nunca omitas pruebas, relajes controles o inventes salidas. Entrega los tres resultados, archivos y riesgos para revisión antes del commit.
