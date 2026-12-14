# AGENTS.md — Reglas del Proyecto DeliveryApp
## Stack y Arquitectura
- Backend: Node.js + Express + better-sqlite3 (`backend/src/`).
- Frontend: Vue 3 + Vite + Pinia + Axios (`frontend/src/`).
- Tests: Vitest + Supertest (`backend/tests/`, `frontend/tests/`).

## Estructura Obligatoria (Separación de Capas)
- `backend/src/db/`: conexión SQLite, migraciones y semilla.
- `backend/src/models/`: únicamente consultas SQL parametrizadas.
- `backend/src/services/`: lógica de negocio pura (sin `req` ni `res` de Express).
- `backend/src/controllers/` y `routes/`: manejo HTTP y enrutamiento.
- `backend/src/middleware/`: JWT, autorización por rol y manejo centralizado de errores.
- `backend/src/utils/`: validadores puros.

## Reglas de Código Limpio (Obligatorias)
- Funciones pequeñas con responsabilidad única (SRP).
- Prohibido usar números mágicos: usar constantes con nombres descriptivos.
- Evitar condicionales negativas complejas; variables booleanas con prefijo claro (`esValido`, `tienePermiso`).
- Prohibido mezclar SQL dentro de `controllers/` o `routes/`.

## Documentación de Referencia
- Antes de implementar o modificar endpoints, leer `docs/dominio.md` y `docs/api.md`.
- Ante ambigüedad en los requisitos, preguntar antes de asumir.

## Comandos de Verificación
- Backend tests: `cd backend && npm test`
- Frontend tests: `cd frontend && npm test`
- Frontend build: `cd frontend && npm run build`