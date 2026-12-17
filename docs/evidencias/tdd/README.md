# Ciclo TDD de salud

El requisito fue conservar `/api/health`, añadir `/health` y detectar el fallo de SQLite incluso con el objeto de conexión abierto. Se ejecutó con Codex y Vitest en la copia de trabajo basada en `e9f4326`. La secuencia se registró antes de modificar el alta pública y el resto de las pruebas.

| Fase | Comando desde la raíz | Observación y evidencia |
|---|---|---|
| RED | `(cd backend && NO_COLOR=1 npm test -- tests/health.test.js)` | [Salida, código 1](red.log). Solo se añadió [la prueba](../../../backend/tests/health.test.js). Cuatro fallos. Sin consulta, 200 en lugar de 503 y dos 404 en el alias. |
| GREEN | `(cd backend && NO_COLOR=1 npm test -- tests/health.test.js)` | [Salida, código 0](green.log). Cuatro aciertos tras introducir el modelo SQLite y compartir un manejador en app.js. |
| REFACTOR | `(cd backend && NO_COLOR=1 npm test)` y `(cd frontend && NO_COLOR=1 npm test)` | [Backend 114/114](refactor-backend.log) y [frontend 28/28](refactor-frontend.log). Se extrajo el controlador, se aisló el error de consulta y se deshabilitó el almacenamiento en caché. |

El caso sano ejecuta la consulta real con un espía sobre `prepare`. El negativo lanza un error controlado y exige el JSON exacto. Se restauran los espías entre pruebas. El [humo local](../smoke-local.log) también comprueba una conexión realmente cerrada. Los conteos posteriores están en la [verificación final](../verificacion-final.md).
