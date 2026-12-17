# Dominio de DeliveryApp

Un pedido vincula una entrega con la cuenta que la solicita. La API es la autoridad sobre identidad, propiedad, importes y estados. Consulta [el contrato HTTP](api.md) y [las pruebas de pedidos](../backend/tests/orders.test.js).

## Participantes y acceso

| Actor | Puede | Límites |
|---|---|---|
| Visitante | Consultar salud, registrarse como cliente e iniciar sesión | Sin acceso a pedidos |
| Cliente (`client`) | Crear pedidos, listar y consultar los propios, filtrar por estado y cancelar antes de la confirmación | No puede actuar por otro cliente ni despachar |
| Operador (`operator`) | Iniciar sesión, ver y filtrar todos los pedidos, consultar detalle y gestionar el despacho | No puede crear ni cancelar pedidos como cliente |
| Administrador del servidor | Aprovisionar un operador con la CLI local | Sin rol HTTP adicional ni endpoint de alta privilegiada |

El registro acepta `client` o ausencia de rol. Solicitar `operator` devuelve 403. Los operadores existentes conservan el acceso. La [semilla local](operaciones.md) requiere activación y contraseña externa. Las cuentas previamente creadas requieren revisión al migrar.

## Datos y reglas

- `users` guarda identificador, nombre, correo único normalizado en minúsculas, hash bcrypt, rol y hora de creación. No se publica el hash.
- `orders` guarda identificador, `user_id` obligatorio, dirección, ítems JSON, total, notas, estado y dos horas UTC. La clave foránea elimina los pedidos al borrar su usuario en SQLite. No existe operación HTTP de borrado.
- Al crear, el servidor toma el propietario del JWT, asigna `pending` e ignora el estado, usuario y total declarados por el navegador. Los precios unitarios proceden del formulario. No hay catálogo para cotejarlos.
- La dirección es texto obligatorio de hasta 200 caracteres. Las notas opcionales admiten hasta 500 y se guardan como `null` cuando faltan, son nulas o quedan vacías. Los límites se aplican tras recortar extremos y usan la longitud de cadenas de JavaScript.
- Dirección y notas son texto plano. Se rechazan etiquetas HTML y caracteres de control C0, DEL y C1, con excepción de tabulaciones y saltos de línea (LF y CR). Se mantienen acentos, apóstrofes y comparaciones como `piso < 10`.
- Entre 1 y 20 ítems. Cada nombre es texto no vacío. Cantidad entera positiva segura y precio numérico finito positivo. Se suman los productos y se redondea el total con `Math.round(suma * 100) / 100`. Se rechaza un resultado nulo, desbordado o sin representación entera segura en centavos.
- Se rechazan etiquetas `script` en dirección, notas, productos, nombre y correo de alta. La interfaz muestra texto escapado. El JSON admite hasta 10 KiB.

## Máquina de estados

```mermaid
stateDiagram-v2
    [*] --> pending : client crea
    pending --> cancelled : client propietario
    pending --> rejected : operator
    pending --> confirmed : operator
    confirmed --> on_the_way : operator
    on_the_way --> delivered : operator
    cancelled --> [*]
    rejected --> [*]
    delivered --> [*]
```

| Origen | Destino | Quién decide |
|---|---|---|
| `pending` | `cancelled` | Cliente dueño |
| `pending` | `confirmed` o `rejected` | Operador |
| `confirmed` | `on_the_way` | Operador |
| `on_the_way` | `delivered` | Operador |
| `cancelled`, `rejected`, `delivered` | Ninguno | Estados finales |

## Casos de uso

1. El cliente inicia sesión, envía una dirección y dos productos. El sistema calcula el total y registra el pedido pendiente. El cliente ve el resumen y abre el detalle.
2. El operador filtra por pendientes, confirma el pedido, marca la salida y finalmente la entrega. El cliente puede consultar cada actualización.
3. Si falta cobertura, el operador rechaza el pedido pendiente. Si el cliente desiste antes de la confirmación, puede cancelarlo. Ambas decisiones son finales.
4. Una cancelación tardía, repetir el estado o saltarse una etapa válida para el rol devuelve 400. Una acción exclusiva de otro rol devuelve 403. La propiedad se comprueba antes de validar el nuevo estado. Un pedido ajeno existente devuelve 403 y uno inexistente, 404.
5. Un formulario inválido no crea un pedido. Si la sesión caduca, el usuario debe volver a identificarse. La interfaz borra la sesión y los pedidos en memoria.
