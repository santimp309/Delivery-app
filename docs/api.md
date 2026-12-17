# Contrato HTTP de DeliveryApp

La base es `/api`. Los cuerpos son JSON, con `Content-Type: application/json`. Para pedidos, enviar `Authorization: Bearer <jwt>`. El servidor acepta JWT firmados con HS256 y vigencia máxima de 15 minutos. Al expirar, iniciar sesión de nuevo. Los nombres de campos son los del JSON. Los ejemplos de contraseña y token son marcadores.

| Método y ruta | Acceso | Éxito | Errores específicos |
|---|---|---|---|
| `GET /api/health` y `GET /health` | Público | 200 | 503 |
| `POST /api/auth/register` | Público, alta de cliente | 201 | 400, 403, 409, 429 |
| `POST /api/auth/login` | Público, ambos roles | 200 | 400, 401, 429 |
| `POST /api/orders` | Cliente | 201 | 400, 401, 403 |
| `GET /api/orders` | Ambos roles | 200 | 400, 401, 403 |
| `GET /api/orders/:id` | Dueño u operador | 200 | 401, 403, 404 |
| `PATCH /api/orders/:id/status` | Según propiedad y transición | 200 | 400, 401, 403, 404 |

## Salud

El mismo [controlador](../backend/src/controllers/healthController.js) ejecuta `SELECT 1` mediante el modelo. Devuelve `Cache-Control: no-store` y uno de estos cuerpos.

| Estado | Cuerpo |
|---|---|
| 200 | `{"status":"ok","database":"connected"}` |
| 503 | `{"status":"error","database":"disconnected"}` |

La consulta comprueba la conexión activa. No verifica integridad, espacio libre ni capacidad de escritura. Si el proceso no arranca, el proxy puede responder 502.

## Autenticación

Registro público, con `role` opcional.

```json
{"name":"Ana Pérez","email":"ana@example.com","password":"<clave-de-ejemplo>","role":"client"}
```

Login de un usuario ya creado.

```json
{"email":"ana@example.com","password":"<clave-de-ejemplo>"}
```

Respuesta de registro (201) o login (200).

```json
{
  "user": {"id":1,"name":"Ana Pérez","email":"ana@example.com","role":"client"},
  "token":"<jwt>"
}
```

- Los campos obligatorios deben ser cadenas no vacías después de quitar espacios extremos. El correo se convierte a minúsculas. El alta comprueba el formato de correo, exige al menos ocho caracteres de contraseña y rechaza etiquetas script en nombre o correo (400).
- Solo se admite `client` o la omisión de `role`. `operator` devuelve 403 con `{"error":"El registro público solo admite el rol client"}`. Otro valor, incluido `null`, devuelve 400. Un correo repetido en un alta válida devuelve 409. El [alta de operadores](operaciones.md) es local.
- El login comprueba correo y contraseña. Si faltan devuelve 400. Si no coinciden devuelve 401. El perfil del operador incluye `"role":"operator"`. Ninguna respuesta contiene el hash. El middleware de pedidos expone internamente solo `req.user = { id, role }`.

## Creación y detalle de pedidos

Ejemplo de `POST /api/orders`.

```json
{
  "delivery_address":"Av. Arce 2140",
  "notes":"Timbre 2B",
  "items":[
    {"name":"Hamburguesa","quantity":2,"unit_price":35},
    {"name":"Papas","quantity":1,"unit_price":15}
  ]
}
```

Respuesta completa al crear (201) o consultar `GET /api/orders/10` (200). SQLite utiliza hora UTC con formato `YYYY-MM-DD HH:mm:ss`. Las fechas son ilustrativas.

```json
{
  "id":10,"user_id":1,"delivery_address":"Av. Arce 2140",
  "items":[
    {"name":"Hamburguesa","quantity":2,"unit_price":35},
    {"name":"Papas","quantity":1,"unit_price":15}
  ],
  "total_amount":85,"notes":"Timbre 2B","status":"pending",
  "created_at":"2026-12-14 15:00:00","updated_at":"2026-12-14 15:00:00"
}
```

- Dirección de 1 a 200 caracteres y notas opcionales de hasta 500 tras `trim`. Notas ausentes, nulas o en blanco se devuelven como `null`. Ambos campos son texto plano. Las etiquetas HTML y los controles C0, DEL y C1 se rechazan con 400 sin insertar el pedido, salvo tabulación, LF y CR. Se conservan comparaciones como `piso < 10` y saltos de línea interiores. Tampoco se admiten etiquetas script en nombres de productos.
- De 1 a 20 ítems. Nombre obligatorio, `quantity` entero seguro desde 1 y `unit_price` número finito mayor que cero. Las cadenas numéricas se rechazan. El total redondeado a centavos debe ser positivo y seguro. Un incumplimiento devuelve 400 sin insertar.
- Se ignoran `user_id`, `status` y `total_amount` enviados al crear. Solo el titular y los operadores pueden consultar el detalle. El identificador debe convertirse a entero positivo seguro. Si es inválido o no existe se devuelve 404. Si pertenece a otro cliente se devuelve 403.

## Listado

`GET /api/orders?status=pending` devuelve resúmenes por ID descendente. El cliente solo recibe los propios y el operador ve todos. Sin resultados devuelve `{"orders":[]}`. Omitir el filtro o usar `?status=` equivale a todos los estados. Los valores admitidos son `pending`, `confirmed`, `on_the_way`, `delivered`, `rejected` y `cancelled`. Valores desconocidos o repetidos devuelven 400.

```json
{"orders":[{"id":10,"user_id":1,"delivery_address":"Av. Arce 2140","total_amount":85,"status":"pending","created_at":"2026-12-14 15:00:00"}]}
```

## Cambio de estado

Para confirmar el pedido anterior, el operador envía `PATCH /api/orders/10/status`.

```json
{"status":"confirmed"}
```

Devuelve 200 con el objeto completo del detalle, `"status":"confirmed"` y `updated_at` recalculado a precisión de segundos. No hay otra ruta HTTP exclusiva de operador.

| Actor | Transiciones autorizadas |
|---|---|
| Cliente dueño | `pending → cancelled` |
| Operador | `pending → confirmed`, `pending → rejected`, `confirmed → on_the_way`, `on_the_way → delivered` |

Después de autenticar, se comprueba existencia (404), propiedad (403), estado ausente, desconocido o repetido (400), destino ajeno al rol (403) y secuencia inválida (400), en ese orden. Los estados finales no admiten cambios. Ver [máquina de estados](dominio.md).

## Errores comunes

Salvo la respuesta de salud, la API usa `{"error":"Descripción"}`. Un JWT ausente, inválido, alterado o vencido produce 401. También se usan 400 para JSON malformado, 404 para rutas inexistentes, 413 para JSON superior a 10 KiB y 500 genérico para fallos internos. La autenticación comparte una cuota por IP de 10 intentos cada 15 minutos por defecto. Al excederla devuelve 429 con cabeceras `RateLimit`. CORS solo publica cabeceras para orígenes habilitados.
