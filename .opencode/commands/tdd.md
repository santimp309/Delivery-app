---
description: Ciclo TDD estricto RED → GREEN → REFACTOR con pausas de verificación
agent: build
---

# Ciclo TDD estricto

Regla o historia a implementar: **$ARGUMENTS**

Si `$ARGUMENTS` está vacío, pregunta cuál es la regla a implementar y detente.

## 0 · Contexto obligatorio

1. Lee `AGENTS.md`, `docs/dominio.md` y `docs/api.md`.
2. Localiza la suite afectada en `backend/tests/` o `frontend/tests/` y el código fuente correspondiente en `backend/src/` o `frontend/src/`.
3. Determina la capa correcta según `AGENTS.md`:
   - Backend: SQL solo en `models/`; lógica de negocio en `services/`; HTTP en `controllers/` y `routes/`; validadores puros en `utils/`.
   - Frontend: stores en `stores/`, llamadas HTTP en `services/`, navegación en `router/`, vistas en `views/`.

## Reglas inquebrantables

- UNA fase por turno: cada fase termina con una PAUSA OBLIGATORIA y espera la confirmación del desarrollador.
- RED: solo se escriben tests. GREEN: solo el mínimo código de producción.
- En GREEN y REFACTOR está prohibido tocar los tests: nada de `skip`, `todo`, borrar casos o relajar aserciones.
- Sin números mágicos: todo límite o valor repetido es una constante con nombre descriptivo.
- En este flujo el desarrollador ejecuta `npm test` manualmente en cada pausa; tú no lo ejecutas.

## FASE 1 · RED (escribir solo los tests que fallan)

1. Escribe únicamente los tests de `$ARGUMENTS`, siguiendo Arrange–Act–Assert y nombres descriptivos en español (convención de las suites actuales).
2. No modifiques código de producción.
3. Cierra el turno con el bloque de pausa:

PAUSA OBLIGATORIA · FASE RED
Archivo(s): <tests creados o modificados>
Comando a ejecutar: `cd backend && npm test` (o `cd frontend && npm test`)
Esperado: <N> test(s) nuevos FALLANDO por <motivo>, el resto en verde.
No continúo hasta que respondas "confirmado".

## FASE 2 · GREEN (código mínimo para pasar)

1. Escribe el código de producción mínimo para poner los tests en verde.
2. Prohibido modificar los tests.
3. Cierra el turno con el bloque de pausa:

PAUSA OBLIGATORIA · FASE GREEN
Archivo(s): <código de producción tocado>
Comando a ejecutar: `cd backend && npm test` (o `cd frontend && npm test`)
Esperado: todos los tests en verde.
No continúo hasta que respondas "confirmado".

## FASE 3 · REFACTOR (limpiar manteniendo verde)

1. Elimina duplicación, mejora nombres y extrae constantes o helpers, respetando la separación de capas de `AGENTS.md`.
2. Si cambió un límite o regla documentada, actualiza `docs/api.md` y/o `docs/dominio.md` para que el contrato siga siendo veraz.
3. Cierra el turno con el bloque de pausa:

PAUSA OBLIGATORIA · FASE REFACTOR
Comando a ejecutar: `cd backend && npm test` y `cd frontend && npm test` (y `cd frontend && npm run build` si se tocó el frontend)
Esperado: suites completas en verde.
Al confirmar, entrego el reporte de cierre (sin commit automático).
