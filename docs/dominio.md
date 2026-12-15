# Dominio del Proyecto — DeliveryApp

## 1. Descripción General
Aplicación web para gestionar pedidos de delivery entre clientes que solicitan envíos y operadores que aprueban, despachan y completan las entregas.

## 2. Actores y Roles
- **cliente (`client`)**:
  - Se registra e inicia sesión.
  - Crea nuevos pedidos de delivery.
  - Consulta únicamente sus propios pedidos y su detalle.
  - Puede cancelar un pedido propio solo mientras esté en estado `pending`.
- **operador (`operator`)**:
  - Inicia sesión con credenciales de operador.
  - Visualiza todos los pedidos del sistema y puede filtrarlos por estado.
  - Confirma o rechaza pedidos en estado `pending`.
  - Avanza pedidos confirmados a `on_the_way` y finalmente a `delivered`.

## 3. Entidades Principales
- **Usuario (`users`)**: `id`, `name`, `email`, `password_hash`, `role` (`client` | `operator`), `created_at`.
- **Pedido (`orders`)**: `id`, `user_id`, `delivery_address`, `items` (lista JSON con `name`, `quantity`, `unit_price`), `total_amount`, `notes`, `status`, `created_at`, `updated_at`.

## 4. Reglas de Negocio
1. Todo pedido debe incluir una dirección de entrega no vacía (máximo **200 caracteres** tras eliminar espacios extremos) y entre **1 y 20 ítems** válidos (`quantity >= 1`, `unit_price > 0`). Las notas son opcionales (máximo **500 caracteres** tras eliminar espacios extremos; si faltan o quedan vacías se guardan como `null`). Un pedido con más de 20 ítems, o con dirección o notas que excedan su límite, se rechaza (`400 Bad Request`) y no se persiste.
2. El `total_amount` se calcula en el backend a partir de los ítems (nunca se confía en un total enviado por el cliente) y debe ser mayor a `0`.
3. Todo pedido nuevo se crea obligatoriamente con estado inicial `pending`.
4. Un `client` nunca puede ver ni modificar pedidos pertenecientes a otro usuario (control anti-IDOR).
5. Un `client` solo puede cambiar el estado de su pedido de `pending` a `cancelled`.
6. Solo un `operator` puede realizar las transiciones:
   - `pending` -> `confirmed`
   - `pending` -> `rejected`
   - `confirmed` -> `on_the_way`
   - `on_the_way` -> `delivered`
7. Los estados `delivered`, `rejected` y `cancelled` son finales: no admiten cambios posteriores.
8. No se permiten transiciones hacia atrás ni saltos de estado (ej. `pending` -> `delivered`).

## 5. Casos de Uso Principales
### Flujo Normal (Ciclo completo de entrega)
1. El `client` inicia sesión y crea un pedido con dirección e ítems.
2. El sistema valida los datos, calcula el total y guarda el pedido en estado `pending`.
3. El `operator` revisa los pedidos pendientes y cambia el estado a `confirmed`.
4. Al despachar el pedido, el `operator` actualiza el estado a `on_the_way`.
5. Al concretar la entrega, el `operator` marca el pedido como `delivered`.

### Flujos Alternativos y Casos Borde
- **Rechazo por operador**: Si el pedido no tiene cobertura o faltan productos, el `operator` pasa el pedido de `pending` a `rejected`.
- **Cancelación por cliente**: Antes de que sea confirmado, el `client` dueño del pedido lo pasa de `pending` a `cancelled`.
- **Cancelación tardía**: Si el `client` intenta cancelar un pedido que ya está `confirmed`, `on_the_way` o `delivered`, el sistema rechaza la operación (`400 Bad Request`).
- **Acceso indebido**: Si un `client` intenta consultar o cancelar un pedido de otro usuario, o intenta marcar un pedido como `confirmed`, el sistema bloquea la acción (`403 Forbidden`).
- **Datos inválidos**: Pedido sin ítems, cantidades negativas o dirección vacía se rechazan (`400 Bad Request`).

## 6. Diagrama de Estados

                      +--> rejected  (solo operator) [FINAL]
                      |
    pending ----------+--> cancelled (solo client dueño) [FINAL]
                      |
                      +--> confirmed (solo operator)
                                |
                                v
                           on_the_way (solo operator)
                                |
                                v
                           delivered  (solo operator) [FINAL]
