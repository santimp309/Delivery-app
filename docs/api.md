# Contrato de API — DeliveryApp

Base URL: `/api`
Formato de intercambio: `application/json`
Autenticación: Header `Authorization: Bearer <jwt_token>` en todas las rutas protegidas.

---

## Convención de Respuestas de Error
Todos los errores devuelven un JSON consistente:

    {
      "error": "Descripción clara del error"
    }

Códigos HTTP utilizados:
- `200 OK`: Consulta o actualización exitosa.
- `201 Created`: Recurso creado exitosamente.
- `400 Bad Request`: Datos inválidos o transición de estado no permitida.
- `401 Unauthorized`: Token ausente, inválido o expirado; credenciales incorrectas.
- `403 Forbidden`: Rol insuficiente o intento de acceso a un recurso ajeno.
- `404 Not Found`: Recurso inexistente.
- `409 Conflict`: El correo electrónico ya está registrado.
- `413 Payload Too Large`: El cuerpo de la solicitud excede el tamaño máximo permitido.
- `429 Too Many Requests`: Demasiadas solicitudes a `/api/auth/*`; reintentar más tarde.

---

## 1. Salud del Sistema
### `GET /api/health`
- **Acceso**: Público.
- **Respuesta `200 OK`**:

    {
      "status": "ok",
      "database": "connected"
    }

---

## 2. Autenticación
### `POST /api/auth/register`
- **Acceso**: Público.
- **Body**:

    {
      "name": "Ana Pérez",
      "email": "ana@example.com",
      "password": "Password123!",
      "role": "client"
    }

- **Reglas**: `role` acepta `"client"` (por defecto) u `"operator"`. `password` mínimo 8 caracteres.
- **Respuesta `201 Created`**:

    {
      "user": {
        "id": 1,
        "name": "Ana Pérez",
        "email": "ana@example.com",
        "role": "client"
      },
      "token": "<jwt_token>"
    }

- **Errores**: `400` (campos faltantes o formato inválido), `409` (email duplicado).

### `POST /api/auth/login`
- **Acceso**: Público.
- **Body**:

    {
      "email": "ana@example.com",
      "password": "Password123!"
    }

- **Respuesta `200 OK`**:

    {
      "user": {
        "id": 1,
        "name": "Ana Pérez",
        "email": "ana@example.com",
        "role": "client"
      },
      "token": "<jwt_token>"
    }

- **Errores**: `400` (campos vacíos), `401` (credenciales inválidas).

---

## 3. Pedidos (`orders`)

### `POST /api/orders`
- **Acceso**: Solo rol `client`.
- **Body**:

    {
      "delivery_address": "Av. Arce 2140, La Paz",
      "notes": "Tocar el timbre 2B",
      "items": [
        { "name": "Hamburguesa Clásica", "quantity": 2, "unit_price": 35.0 },
        { "name": "Papas Fritas", "quantity": 1, "unit_price": 15.0 }
      ]
    }

- **Reglas**: `delivery_address` es obligatoria, máximo **200 caracteres** (tras `trim`). `notes` es opcional, máximo **500 caracteres** (tras `trim`); si falta o queda vacía se guarda como `null`.
- **Respuesta `201 Created`**:

    {
      "id": 10,
      "user_id": 1,
      "delivery_address": "Av. Arce 2140, La Paz",
      "notes": "Tocar el timbre 2B",
      "items": [
        { "name": "Hamburguesa Clásica", "quantity": 2, "unit_price": 35.0 },
        { "name": "Papas Fritas", "quantity": 1, "unit_price": 15.0 }
      ],
      "total_amount": 85.0,
      "status": "pending",
      "created_at": "2026-12-14T15:00:00.000Z",
      "updated_at": "2026-12-14T15:00:00.000Z"
    }

- **Errores**: `400` (sin ítems, más de 20 ítems, cantidades/precios inválidos, dirección vacía o dirección/notas que excedan 200/500 caracteres), `401`, `403` (si intenta crear un `operator`).

### `GET /api/orders`
- **Acceso**: `client` y `operator`.
- **Query opcional**: `?status=pending` (`pending` | `confirmed` | `on_the_way` | `delivered` | `rejected` | `cancelled`).
- **Comportamiento**:
  - `client`: devuelve únicamente sus propios pedidos.
  - `operator`: devuelve todos los pedidos del sistema.
- **Respuesta `200 OK`**:

    {
      "orders": [
        {
          "id": 10,
          "user_id": 1,
          "delivery_address": "Av. Arce 2140, La Paz",
          "total_amount": 85.0,
          "status": "pending",
          "created_at": "2026-12-14T15:00:00.000Z"
        }
      ]
    }

- **Errores**: `400` (filtro `status` inválido), `401`.

### `GET /api/orders/:id`
- **Acceso**: `client` (solo si es dueño del pedido) u `operator`.
- **Respuesta `200 OK`**: Objeto completo del pedido (mismo formato que `POST /api/orders`).
- **Errores**: `401`, `403` (si un `client` consulta el pedido de otro usuario), `404` (pedido no existe).

### `PATCH /api/orders/:id/status`
- **Acceso**: `client` (solo `pending -> cancelled` en pedidos propios) u `operator` (`pending -> confirmed/rejected`, `confirmed -> on_the_way`, `on_the_way -> delivered`).
- **Body**:

    {
      "status": "confirmed"
    }

- **Respuesta `200 OK`**: Objeto actualizado del pedido con el nuevo `status` y `updated_at`.
- **Errores**:
  - `400`: Estado desconocido o transición no permitida por la máquina de estados.
  - `401`: Sin token válido.
  - `403`: El rol no tiene permiso para esa transición o el pedido pertenece a otro cliente.
  - `404`: Pedido no encontrado.
