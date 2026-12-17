# DeliveryApp

Aplicación de pedidos de entrega con clientes y operadores. Vue 3, Vite, Pinia, Vue Router y fetch consumen la API de Express con SQLite. El cliente se registra, crea pedidos y puede cancelar los pendientes propios. Los operadores se aprovisionan localmente.

**[Auditoría final](AUDITORIA_FINAL.md) · [Checklist de la guía](docs/checklist-entrega.md) · [Verificación local](docs/evidencias/verificacion-final.md)**

## Inicio rápido

Con Node 22 y OpenSSL, ejecutar en Bash desde la raíz. Si ya existe `backend/.env`, comprobar que contenga un `JWT_SECRET` aleatorio de al menos 32 caracteres útiles.

```bash
cd backend
umask 077
if [ ! -e .env ]; then
  sed '/^JWT_SECRET=/d' .env.example > .env
  printf 'JWT_SECRET=%s\n' "$(openssl rand -hex 32)" >> .env
fi
npm ci
npm run dev
```

En otra terminal desde la raíz, ejecutar `cd frontend && npm ci && npm run dev`. Abrir [la interfaz local](http://localhost:5173) y verificar `curl -fsS http://localhost:3000/health`. Para crear un operador, habilitar la demostración explícita o desplegar con Docker, seguir [operaciones](docs/operaciones.md). La semilla está bloqueada en producción.

## Pruebas y evidencias

```bash
(cd backend && npm test && npm audit --audit-level=high)
(cd frontend && npm test && npm run build && npm audit --audit-level=high)
node scripts/smoke-local.mjs
```

La última [ejecución limpia](docs/evidencias/suites-build-audit.log) pasó 152 pruebas de backend y 49 de frontend, el build y las auditorías de dependencias. El [humo local](docs/evidencias/smoke-local.log) usa una base desechable. La publicación GHCR, el ensayo con Docker y el intercambio real están pendientes.

| Área | Documentos y pruebas |
|---|---|
| Contexto | [Reglas](AGENTS.md), [dominio y estados](docs/dominio.md), [contrato HTTP](docs/api.md), [referencia MedApp](docs/evidencias/referencia-medapp.log) |
| Prompts y revisión humana | [Bitácora y reconstrucciones](docs/prompts-log.md), [comando /tdd](.opencode/commands/tdd.md), [comando /audit-sec](.opencode/commands/audit-sec.md) |
| QA | [Plan y defectos](docs/qa-plan.md), [TDD real](docs/evidencias/tdd/README.md), [casos backend](docs/evidencias/backend-tests.log), [casos Vue](docs/evidencias/frontend-tests.log) |
| Seguridad | [Matriz de amenazas](docs/security-plan.md), [SE-01/02/03](backend/tests/security.test.js), [Gitleaks](.gitleaks.toml) |
| Entrega | [CI](.github/workflows/ci.yml), [Docker y GHCR](.github/workflows/docker.yml), [Compose local](docker-compose.yml), [producción](docker-compose.prod.yml), [Actions del proyecto](https://github.com/santimp309/delivery-app/actions) |
| Operaciones | [Instalación, respaldo y restauración](docs/operaciones.md), [ensayo de rollback](docs/evidencias/rollback/README.md), [workflow manual](.github/workflows/rollback.yml) |
| Mantenimiento | [Protocolo y simulación](docs/mantenimiento.md), [parche de la rama separada](docs/evidencias/mantenimiento/cambio.patch) |
