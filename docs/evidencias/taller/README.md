# Taller de Seguridad y CI/CD

## Evidencia local del 17 de diciembre de 2026

Codex trabajó en `test/security-gate-regression` desde `0e4a1e7`. Tras `git fetch origin --no-tags --quiet`, `origin/main` apuntaba a `e9f4326`. En ese momento `git ls-remote origin 'refs/tags/v*' 'refs/heads/test/security-gate-regression'` no devolvió referencias. No se enviaron cambios remotos.

| Punto verificable | Resultado |
|---|---|
| [RED](red.log) · `171a897` | Se añadieron solo pruebas. 50 pasaron y 4 fallaron con 201 frente al 400 esperado. Dirección con etiqueta de imagen o NUL y notas con SVG o ESC. Código 1 |
| [GREEN](green.log) · corrección en `2f82064` | Misma suite y aserciones, 54/54. Se conservó el mensaje existente para script durante la refactorización |
| [Ejecución limpia](verificacion.log) · `2a3cf10` | Node 22.24.0, npm 10.9.9. Backend 166/166, Vue 49/49, Vite, ambas auditorías high y humo con SQLite en disco. 215 pruebas, incluidas las 201 iniciales |
| [Controles locales](verificacion.log) | actionlint 1.7.7, sintaxis Bash, índice de Git y Gitleaks 8.24.3 sobre 22 commits en ese momento. Compose independiente 2.39.4 validó base, producción y ensayo |

Los registros indican los comandos ejecutados, con ruta local sustituida por `<repo>`, espacios finales recortados y códigos de salida anotados. Las pruebas enfocadas se incluyen en el total. Se verificaron los SHA-256 de las herramientas temporales. Para Compose se usó un secreto aleatorio efímero, origen local y `IMAGE_TAG=v1.0.0` como ejemplo. El puerto del ensayo fue `127.0.0.1:0`. Los nombres de imágenes de `config --images` solo acreditan la configuración.

Controles adicionales realizados en local:

- Se ejecutó el bloque de selección de [.github/workflows/docker.yml](../../../.github/workflows/docker.yml) con Bash y eventos simulados. Seleccionó `latest`, `v1.0.0` y `v1.1.0` para el SHA de origen. Rechazó `v1.x` y un SHA de la rama local fuera de `origin/main`. El evento PR no produjo etiqueta. No se crearon tags.
- En una base SQLite temporal, se creó un pedido de total 6, se ejecutó `node scripts/backup.js` desde backend y se canceló el pedido. Se cerró la base, se comprobó la copia con `PRAGMA integrity_check` y se reabrió en lugar de la original. La consulta de ID, total y estado devolvió `1, 6, pending`. Queda pendiente la misma comprobación en Compose.
- El detector de archivos rastreados devolvió 1 ante un archivo vacío en un índice aislado y 0 al retirarlo. Se puede repetir desde la raíz con Bash. El índice y la carpeta pertenecen exclusivamente a la prueba.

```bash
set -e
scanner="$PWD/scripts/check-sensitive.mjs"
sandbox=$(mktemp -d)
git init --quiet "$sandbox"
(
  cd "$sandbox"
  mkdir config
  touch config/.env.prueba
  git add config/.env.prueba
  code=0
  node "$scanner" || code=$?
  test "$code" = 1
  git update-index --force-remove config/.env.prueba
  node "$scanner"
)
```

## Evidencias externas pendientes

**No ejecutar los envíos sin autorización.** El primer envío incluye también el trabajo previo de `0e4a1e7`. Revisar `git diff --stat origin/main..HEAD`, incluidos los dos DOCX preexistentes, y confirmar que se pueden compartir. Si cambia el destino o la rama ya existe, revisar la divergencia antes de continuar. No usar force push.

### 1. RED en un único PR

Con autorización para el primer push, enviar únicamente el punto RED. El comando usa el SHA como origen para mantener localmente todos los cambios posteriores.

```bash
git fetch origin --no-tags
git merge-base --is-ancestor origin/main 171a897
git ls-remote origin refs/heads/test/security-gate-regression
git push origin 171a8973ce834e7d7d799b348f3bd7e9ed206da0:refs/heads/test/security-gate-regression
```

En [Pull requests](https://github.com/santimp309/delivery-app/pulls), crear un PR hacia `main` desde esa rama. Esperar a que termine la ejecución para evitar su cancelación. Guardar enlace del PR, SHA de la rama, URL del run, SHA que probó Actions, log de **Backend tests** y estado de Docker. Validar que el motivo del fallo sea la aserción 201/400. El job **Security gate** comprueba dependencias, archivos y secretos de forma independiente y puede quedar verde. El workflow de RED todavía no incluye el ensayo automático del PR.

### 2. Comprobar protección de rama

En la revisión inicial, GET `/repos/santimp309/delivery-app/branches/main` devolvió `protected: false` y GET `/repos/santimp309/delivery-app/rules/branches/main` devolvió una lista vacía. Un fallo de CI y la omisión de Docker por `needs` no acreditan una prohibición de merge.

Si se quiere demostrar el bloqueo, un administrador autorizado debe revisar **Settings → Rules → Rulesets**. Crear o ajustar una regla activa para `main`, exigir PR y comprobaciones de estado y seleccionar los nombres exactos ofrecidos por GitHub para **Backend tests**, **Frontend tests** y **Security gate**. Revisar excepciones. Una vez ejecutados los nuevos jobs, valorar exigir también los de Docker y recuperación. Guardar la regla y el mensaje de bloqueo del PR con una cuenta sin excepción mientras el check requerido esté en rojo. Un borrador o la falta de permisos también pueden impedir un merge. Registrar la causa exacta. [Protección de ramas en GitHub](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches).

### 3. GREEN y recuperación en Actions

Tras capturar RED y con autorización para el segundo envío, actualizar la misma rama.

```bash
git push origin refs/heads/test/security-gate-regression:refs/heads/test/security-gate-regression
```

En el mismo PR, comprobar el nuevo SHA y guardar el segundo run. Exigir pruebas, build, auditorías, Gitleaks, ambos servicios saludables en `docker-pr`, portada y las dos consultas de salud. Revisar `rollback-pr` y descargar **Artifacts → rollback-<run_id>-<intento>**. Contrastar el log con [los criterios del ensayo](../rollback/README.md). El artefacto también se intenta guardar si falla el job. En PR, `docker-publish` debe omitirse. Si falla algún paso, guardar el error y corregirlo antes de aprobar.

La variante defectuosa solo se construye en el runner aislado. El ensayo comprueba 200 → 503 → 200, recreación sobre el mismo volumen, conservación del pedido, cancelación y recuperación del respaldo. Tras integrar el workflow en la rama predeterminada se podrá repetir desde **Actions → Local rollback drill → Run workflow**. [Ejecución manual en GitHub](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow).

### 4. Versión estable

Solo con revisión aprobada y autorización para integrar y publicar. El merge a `main` activa automáticamente la publicación de ambos paquetes por SHA y `latest`. Comprobar los permisos de escritura en GHCR para el repositorio, esperar el run de main y anotar el SHA verificado. Para evitar integrar el punto RED como commit independiente, se puede usar **Squash and merge**. No mezclar la imagen de fallo con la publicación.

Una vez autorizada específicamente la etiqueta, en Bash, sustituir el marcador por el SHA completo del run verde de main. Confirmar también que la versión esté libre en ambos paquetes de GHCR.

```bash
set -e
git fetch origin --no-tags
stable_sha='<SHA_COMPLETO_APROBADO>'
test "$(git rev-parse origin/main)" = "$stable_sha"
remote_tag=$(git ls-remote origin refs/tags/v1.0.0)
test -z "$remote_tag"
git tag -a v1.0.0 "$stable_sha" -m "DeliveryApp v1.0.0"
git push origin refs/tags/v1.0.0
```

Si ya existe, no mover la etiqueta. Seleccionar otra versión aprobada. Guardar el run de la etiqueta con QA, Security gate y Docker aprobados. En **Packages**, conservar los enlaces y digests de backend y frontend para el mismo tag. Con permisos de lectura, verificar ambos mediante `docker buildx imagetools inspect ghcr.io/santimp309/delivery-app-backend:v1.0.0` y el equivalente para `delivery-app-frontend`. El [runbook](../../operaciones.md) cubre despliegue y recuperación. Un ensayo local del runner no certifica una reversión entre dos versiones publicadas.
