# Mantenimiento cruzado

## Estado y alcance

El intercambio entre equipos, la consigna sorpresa del docente, el PR y su ejecución de Actions están **pendientes**. No hay una sesión nueva de OpenCode acreditada. Se preparó una simulación interna con Codex en un worktree independiente. El ejercicio partió del contexto y código de `e9f4326` sin explicaciones de un equipo externo. El worktree aisló los archivos, pero no equivale a una sesión limpia del agente.

## Simulación interna de mantenimiento

**Requisito propuesto internamente.** Si una fecha del pedido no se puede interpretar, mostrar el mismo guion que para una fecha ausente. Conservar la hora local de los valores SQLite válidos.

**Impacto.** El formato común de `frontend/src/utils/orders.js` afecta a los dos dashboards y a OrderDetailPanel. No cambia la base de datos, el contrato ni los permisos. El caso ilegible producía `RangeError: Invalid time value`. Se comprueba el valor de `date.getTime()` antes de formatearlo.

| Evidencia | Resultado |
|---|---|
| [RED](evidencias/mantenimiento/red.log) | 1 fallo y 1 acierto en `npm test -- tests/formatDateInvalid.test.js` |
| [GREEN, suite y build](evidencias/mantenimiento/green.log) | 2/2 dirigidas, 30/30 del frontend de esa rama. Build a directorio temporal |
| [Commit local](evidencias/mantenimiento/commit.log) | `74f79276076a3cee70ee15fd6e1819eefbdc578a` en `mantenimiento/fecha-invalida` |
| [Parche portable](evidencias/mantenimiento/cambio.patch) | Utilidad, prueba y `docs/mantenimiento-fecha.md` con alcance y verificación |

Se usó `git worktree add -b mantenimiento/fecha-invalida <directorio-temporal> e9f4326` y se retiró ese worktree al cerrar. La rama se conserva localmente. Este cambio está separado de la entrega principal. Para revisar sin modificar archivos usar `git show 74f7927` o consultar el parche. Tras publicar la entrega principal se puede preparar un PR del ensayo desde la rama local con `git push -u origin mantenimiento/fecha-invalida` y abrirlo hacia main. En otro clon aplicar el parche en una rama nueva con `git apply docs/evidencias/mantenimiento/cambio.patch` y repetir las pruebas. El PR del ensayo seguiría siendo interno.

## Protocolo del reto real

1. Entregar el repositorio sin explicación verbal. Recibir el repositorio ajeno y registrar URL, SHA inicial, equipo receptor y texto exacto del requerimiento del docente. Conservar los enlaces reales de ambas direcciones.
2. Abrir una sesión limpia de OpenCode (Ctrl+X, N) en la raíz recibida. Usar solo `AGENTS.md`, `docs/`, `.opencode/commands/` y el código del repositorio. En Plan, proponer impacto y pruebas sin editar con los cinco bloques. Documentar decisiones de revisión.
3. Crear una rama de trabajo. Con aprobación humana pasar a Build, usar `/tdd <regla>`, conservar RED, GREEN y refactor. Revisar permisos con `/audit-sec` en Plan. Incluir una prueba de seguridad si cambia el acceso o el alcance de datos.
4. Actualizar los documentos afectados, reglas, API y QA. Ejecutar los comandos del repositorio, revisar `git diff` y `git diff --check`. Explicar el cambio, los riesgos y el criterio de aceptación antes del commit.
5. Publicar la rama en el repositorio autorizado o fork y abrir un PR real hacia la rama principal del equipo propietario. Adjuntar requisito, diseño, diff, comandos, salidas, SHA, URL de Actions y revisión del equipo. En un PR de DeliveryApp se verifica Docker sin publicar paquetes.

Ejemplo de comandos adaptables para el repositorio recibido. Ejecutar el primer bloque antes del cambio y el segundo tras la revisión. Seleccionar también los nuevos archivos del requisito.

```bash
git switch -c mantenimiento/reto-docente
```

```bash
git diff --check
git add -- AGENTS.md docs backend/src backend/tests frontend/src frontend/tests
git diff --cached --check
git diff --cached
git commit -m "feat: implementar requisito de mantenimiento asignado"
git push -u origin mantenimiento/reto-docente
gh pr create --base main --head mantenimiento/reto-docente --web
```

Si falta GitHub CLI, usar **Compare & pull request** en GitHub. Completar aquí los dos PR, el resultado de CI y la valoración del equipo al terminar el intercambio.
