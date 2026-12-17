# Ensayo de rollback en Compose

**Pendiente de ejecución.** La estación carecía de Docker Engine y del comando `docker`. Se verificaron la sintaxis Bash y la configuración con Compose independiente. El [humo de Node](../smoke-local.log) comprueba SQLite, pero no demuestra rollback de imágenes. Tampoco existe aquí una ejecución demostrada con versiones de GHCR.

## Reproducción en una máquina de pruebas

Requiere Bash, Docker con Compose v2, curl, Node 22 y OpenSSL. Desde la raíz y con un daemon de pruebas ejecutar lo siguiente.

```bash
set -o pipefail
docker version
docker compose version
bash scripts/rollback-drill.sh 2>&1 | tee docs/evidencias/rollback/ensayo-local.log
```

En el PR verde, [CI](../../../.github/workflows/ci.yml) llama al ensayo automáticamente tras Docker. Cuando el workflow exista en la rama predeterminada, también se podrá lanzar [Local rollback drill](../../../.github/workflows/rollback.yml) desde Actions mediante **Run workflow**. Descargar el artefacto `rollback-<run_id>-<intento>`, revisar `rollback.log` y registrar URL, SHA de checkout, fecha y resultado del job. El artefacto se intenta guardar incluso si el ensayo falla. Si falla conservar también el diagnóstico, siempre sin credenciales.

## Criterios que debe demostrar el registro

1. [El script](../../../scripts/rollback-drill.sh) genera un proyecto aleatorio, credenciales efímeras, etiquetas locales únicas y un puerto libre en loopback. No lee el archivo .env del proyecto.
2. Construye las dos imágenes, espera el estado saludable y comprueba ambos endpoints. Registra un cliente, crea un pedido con total 6 y exporta una copia en línea fuera del volumen.
3. Construye otra imagen del frontend que solo cambia `/health` para devolver 503. Sustituye el frontend y exige ese código exacto. Las etiquetas locales terminan en `v1.0.0` y `v1.1.0-fault`. Ninguna se envía al registro.
4. Vuelve a la etiqueta estable local recreando ambos contenedores sobre el volumen del ensayo. Exige un ID de contenedor backend diferente y el mismo nombre de volumen. Verifica ambas rutas de salud y un login nuevo.
5. Exige que el listado contenga el mismo ID, total 6 y estado pending antes de restaurar.
6. Cancela el pedido, detiene servicios y restaura la copia tras verificar `integrity_check`. Exige nuevamente salud, login y el pedido pendiente. Muestra `compose ps` y limpia únicamente recursos del proyecto temporal.

Un ensayo satisfactorio debe incluir todos esos pasos y código de retorno 0. Para una reversión en GHCR seguir [operaciones](../../operaciones.md) con dos versiones realmente disponibles y registrar sus digests por separado.
