# Laboratorio 14 · Componentes de una aplicación de comercio electrónico

**Alumno** · Michael Fernandez Camarena
**Institución y curso** · TECSUP · Desarrollo de Aplicaciones Empresariales · 2026-2
**Laboratorio 14** · Pasos 1 a 13.

## Paso 01 · Modelos de pedidos y precio histórico

**Alumno** · Michael Fernandez Camarena
**Código relevante** · [orders/models.py](backend/orders/models.py) y [orders/tests.py](backend/orders/tests.py).

`Order` registra al usuario, la fecha de creación y el estado inicial `pending`. `OrderItem` registra el producto, la cantidad y el precio unitario de compra. El total se obtiene con `Decimal`, sumando los subtotales calculados a partir del precio histórico. Cambiar el precio actual del catálogo conserva el total del pedido.

```python
@property
def subtotal(self):
    return self.unit_price * self.quantity
```

La base de datos exige una cantidad mayor o igual a 1, un precio no negativo y una sola línea por producto y pedido. Protege al usuario y al producto referenciados. El borrado de un pedido elimina sus líneas en cascada. Si el CRUD del catálogo intenta eliminar un producto con pedidos, la API devuelve `409`.

**Evidencia del esquema** · [Migración aplicada](evidencias/01-migraciones.png) y [pedido de demostración en Admin](evidencias/02-admin-pedido.png) con estado inicial, cantidades, precios históricos y subtotales.

| Caso | Resultado verificado |
|---|---|
| Creación de pedido | Estado `pending`, fecha asignada y relación con el usuario. |
| Cálculo monetario | Tres unidades a S/ 9.90 totalizan S/ 29.70 y conservan ese importe después de cambiar el precio del catálogo. |
| Restricciones | Se rechazan cantidad cero o negativa, precio negativo, estado no permitido y producto duplicado en un pedido. El precio cero es válido. |
| Integridad referencial | Se bloquea el borrado del producto y usuario referenciados. Al borrar el pedido se eliminan sus líneas y se conserva el producto. La API responde `409` al intentar borrar un producto referenciado. |

## Paso 02 · Migraciones y visualización en Django Admin

**Alumno** · Michael Fernandez Camarena
**Código relevante** · [orders/migrations/0001_initial.py](backend/orders/migrations/0001_initial.py), [orders/admin.py](backend/orders/admin.py) y [config/settings.py](backend/config/settings.py).

La migración inicial depende de `catalog.0001_initial` y del modelo de usuario configurado en Django. Admin registra `Order` y `OrderItem`. Un `TabularInline` de consulta muestra producto, cantidad, precio histórico y subtotal en el formulario del pedido.

```python
class OrderItemInline(admin.TabularInline):
    model = OrderItem
    fields = ['product', 'quantity', 'unit_price', 'subtotal']
    readonly_fields = fields
    extra = 0
    can_delete = False
```

![Salida real de verificación de migraciones de Lab14](evidencias/01-migraciones.png)

La primera captura muestra en el navegador la salida real de `showmigrations` y `check` ejecutados con el Python de Lab14.

![Formulario de Django Admin con las líneas de un pedido](evidencias/02-admin-pedido.png)

La segunda captura muestra el formulario real de Django Admin. El pedido de demostración tenía dos líneas y un total de S/ 7,897.90. Al terminar se eliminaron el pedido, el usuario temporal y su sesión. Se compararon los ocho valores de stock antes y después y coincidieron.

| Caso | Resultado verificado |
|---|---|
| Migraciones | `orders.0001_initial` aplicada. `makemigrations --check --dry-run` no encontró cambios y `django check` no encontró incidencias. |
| Registro e Inline | Las pruebas de Admin confirman el registro de ambos modelos, acceso al formulario y visualización de la línea con precio y subtotal. El Inline se muestra en modo consulta. |

### Resultados de verificación de la fase 01

- **Backend** · 97 pruebas aprobadas, incluidas 8 nuevas de pedidos, integridad, catálogo protegido y Admin.
- **Frontend** · 58 pruebas de Node aprobadas. Vite compiló la aplicación y Oxlint terminó correctamente.
- **Integración y navegador** · 11 comprobaciones de integración y 27 de navegador para el catálogo, 68 del módulo heredado de Cine, y 44 de Quiz con Django. Quiz también aprobó 47 comprobaciones con una API de prueba independiente. Se verificó la limpieza de los datos temporales.
- **Catálogo y CORS** · 3 categorías, 8 productos y 8 imágenes PNG verificados por HTTP. El origen de Vite de Lab14 recibió el encabezado CORS y el puerto de Lab13 quedó fuera de la lista permitida.

## Paso 03 · Autenticación y emisión del token

**Alumno** · Michael Fernandez Camarena
**Código relevante** · [accounts/serializers.py](backend/accounts/serializers.py), [accounts/views.py](backend/accounts/views.py) y [config/settings.py](backend/config/settings.py).

`CredentialsSerializer` valida el nombre y la contraseña. La vista llama a `authenticate()` y usa `UserSerializer` para exponer únicamente el identificador, el nombre de usuario y los nombres públicos. El token de DRF se crea una vez por usuario y se reutiliza.

```python
user = authenticate(request=request, **credentials.validated_data)
# After authentication and the active-user check:
token, _ = Token.objects.get_or_create(user=user)
```

Se aplicaron las cuatro migraciones de `rest_framework.authtoken`. DRF usa `TokenAuthentication` y conserva la autenticación por sesión y básica que ya ofrecía la API. Django Admin sigue autenticando al personal con su sesión habitual.

**Evidencia funcional** · [Ingreso exitoso con token oculto](evidencias/03-login-exitoso.png) y [rechazo con mensaje genérico](evidencias/04-login-fallido.png).

| Caso | Resultado automatizado |
|---|---|
| Cuenta activa, credenciales correctas | `200`, identidad pública y token. La respuesta excluye la contraseña y otros campos privados, y lleva `Cache-Control: no-store`. |
| Segundo ingreso | Se devuelve el mismo token. Existe un único registro de token para el usuario. |
| Contraseña incorrecta, cuenta desconocida o inactiva | `401` con mensaje genérico. En estos casos no se crea un token. |
| Campos faltantes o inválidos | `400` con errores por campo, sin reproducir los valores ingresados. |
| Autenticación DRF | Un token válido identifica al usuario en el catálogo. Un token inválido devuelve `401` y el catálogo sigue disponible para solicitudes anónimas. |

## Paso 04 · Ruta de ingreso y comprobación mediante cliente REST

**Alumno** · Michael Fernandez Camarena
**Código relevante** · [accounts/urls.py](backend/accounts/urls.py), [config/api_urls.py](backend/config/api_urls.py) y [accounts/tests.py](backend/accounts/tests.py).

La ruta es `POST http://127.0.0.1:8001/api/auth/login/`. Michael creó `cliente01` y `cliente02` desde Django Admin e introdujo ambas contraseñas de forma local. Se verificó en la base de datos que las dos cuentas están activas, con `is_staff=False` e `is_superuser=False`, y sin grupos ni permisos asignados directamente.

| Caso | Resultado observado en el cliente REST |
|---|---|
| Ingreso de `cliente01` con su contraseña | `200 OK` con la identidad de `cliente01` y su token. El cliente reemplazó el valor del token por `[oculto]` antes de mostrarlo. |
| Ingreso de `cliente01` con una contraseña incorrecta | `401 Unauthorized` con un mensaje genérico como único campo de respuesta. |

La comprobación HTTP contra el servidor local confirmó `400` para una solicitud sin campos y `401` para una cuenta desconocida, con `WWW-Authenticate: Token`. El catálogo público y la página de ingreso de Django Admin respondieron `200`.

![Ingreso exitoso de cliente01 con HTTP 200 y token oculto](evidencias/03-login-exitoso.png)

![Ingreso fallido con HTTP 401 y mensaje genérico](evidencias/04-login-fallido.png)

**Verificación de la fase 02** · 104 pruebas de Django aprobadas, incluidas 7 de ingreso. `django check` terminó sin incidencias y `makemigrations --check --dry-run` no detectó cambios.

## Paso 05 · Servicio de ingreso y formulario controlado

**Alumno** · Michael Fernandez Camarena
**Código relevante** · [authService.js](frontend/src/services/authService.js) y [LoginPage.jsx](frontend/src/pages/LoginPage/LoginPage.jsx).

`authService.login()` envía usuario y contraseña a `POST /api/auth/login/` y valida que la respuesta tenga identidad y token. React controla los campos, marca los obligatorios antes del envío y traduce el error de credenciales que devuelve Django. La contraseña se limpia al terminar el intento.

![Formulario de React mostrando el error real HTTP 401](evidencias/05-login-error.png)

| Caso | Resultado observado |
|---|---|
| Formulario vacío | Los dos campos se marcan como obligatorios. El formulario no dispara una solicitud al backend. |
| Contraseña incorrecta de `cliente01` | Django devuelve `401`. React muestra «Usuario o contraseña incorrectos» y deja el campo de contraseña vacío. |
| Ingreso de `cliente01` con la contraseña introducida por el alumno | React establece la sesión y devuelve al usuario a Mis pedidos. |

## Paso 06 · Sesión compartida y cabecera

**Alumno** · Michael Fernandez Camarena
**Código relevante** · [AuthContext.jsx](frontend/src/auth/AuthContext.jsx), [session.js](frontend/src/auth/session.js), [api.js](frontend/src/services/api.js) y [StoreHeader.jsx](frontend/src/components/StoreHeader/StoreHeader.jsx).

El proveedor comparte la sesión y la recupera desde `localStorage` al iniciar React. Guarda únicamente la identidad y el token. La cabecera usa el nombre registrado y recurre a `username` si los nombres están vacíos. Al cerrar sesión se borran ambos datos de la memoria y del almacenamiento.

```javascript
const token = config.requiresAuth && getAuthSession()?.token
```

Además de la marca explícita, el interceptor comprueba el origen y la ruta base antes de agregar el encabezado. Las pruebas de Node confirmaron el envío selectivo y la omisión del token en peticiones públicas, externas o fuera de la ruta base.

![Identidad de cliente01 y acción Cerrar sesión en la cabecera de Mis pedidos](evidencias/06-identidad-usuario.png)

| Caso | Resultado observado en Chrome |
|---|---|
| Identidad en la cabecera | Se muestra `cliente01` como nombre de usuario junto a «Cerrar sesión». La captura solo muestra la interfaz. |
| Recargar Mis pedidos | React restaura la identidad y el token desde `localStorage` y mantiene `/orders?source=lab14`. La contraseña queda fuera de la sesión almacenada. |
| Cerrar sesión desde Confirmar compra | Desaparece la identidad de la cabecera, se elimina la clave `lab14-dea:auth` y React redirige al ingreso con `/checkout` como destino. |

## Paso 07 · Catálogo, detalle y rutas protegidas

**Alumno** · Michael Fernandez Camarena
**Código relevante** · [App.jsx](frontend/src/App.jsx), [navigation.js](frontend/src/components/Router/navigation.js), [returnPath.js](frontend/src/auth/returnPath.js) y [ProductDetailPage.jsx](frontend/src/pages/ProductDetailPage/ProductDetailPage.jsx).

El enrutador de TechStore mantiene el catálogo, el CRUD y Quiz. Se añadieron el detalle de producto, el carrito, el ingreso, Mis pedidos y la confirmación de compra. `/orders` y `/checkout` requieren sesión. El ingreso acepta destinos de retorno de esas rutas locales y conserva sus parámetros.

![Ingreso requerido al abrir Mis pedidos directamente](evidencias/07-ruta-protegida.png)

| Caso | Resultado observado |
|---|---|
| Abrir `/orders?source=lab14` sin sesión | React redirige al ingreso, informa que la sesión se requiere para ver los pedidos y conserva la ruta completa. |
| Ingresar desde esa redirección | React vuelve a Mis pedidos y conserva el parámetro `source=lab14`. |
| Abrir `/checkout` sin sesión | React redirige al ingreso y conserva `/checkout` como destino. |
| Volver a abrir Mis pedidos tras cerrar sesión | React vuelve a pedir el ingreso. |

En la fase 03 se prepararon las pantallas de carrito, confirmación e historial. La fase 05 completó la protección en el servidor con `TokenAuthentication` e `IsAuthenticated` en [orders/views.py](backend/orders/views.py).

| Caso de seguridad de la API | Resultado observado |
|---|---|
| `GET` o `POST /api/orders/` sin token | `401` en ambos casos. Las pruebas de Django confirman que una sesión de Django por sí sola tampoco autoriza pedidos. |
| Consultar pedidos desde otra cuenta | `200` con historial vacío durante la compra de prueba. Cada cuenta recibe únicamente sus pedidos. |
| Consultar o modificar el catálogo | La lectura pública devolvió `200`. Una escritura con token de comprador devolvió `403`. Las cuentas de personal conservaron el CRUD. |
| Eliminar un producto comprado desde una cuenta de personal | `409`, con el producto conservado. |

**Verificación de la fase 03** · 64 pruebas de Node aprobadas, incluidas 6 nuevas de autenticación y retorno, y 28 comprobaciones del navegador contra el catálogo real. La compilación de React terminó correctamente.

## Paso 08 · Carrito compartido y persistente

**Alumno** · Michael Fernandez Camarena
**Código relevante** · [CartProvider.jsx](frontend/src/cart/CartProvider.jsx), [cart.js](frontend/src/cart/cart.js), [AddToCartButton.jsx](frontend/src/components/AddToCartButton/AddToCartButton.jsx) y [StoreHeader.jsx](frontend/src/components/StoreHeader/StoreHeader.jsx).

`CartContext` mantiene un único estado para el catálogo, el detalle, el carrito y el contador. El identificador del producto determina la línea. Agregar el mismo producto incrementa sus unidades hasta el stock conocido. Un dato más reciente del catálogo o detalle actualiza el precio provisional y ajusta la cantidad si el stock bajó. Si el producto llega a cero unidades disponibles, se retira esa línea.

```javascript
quantity: Math.min(product.stock, (previous?.quantity ?? 0) + 1)
```

El proveedor guarda las líneas en `localStorage` y las valida al abrir la aplicación. Descarta entradas incompatibles o duplicadas, ajusta cantidades superiores al stock guardado y recupera el estado vacío ante JSON inválido.

![Carrito compartido con dos líneas, tres unidades y su total provisional](evidencias/08-carrito-compartido.png)

| Caso | Resultado observado |
|---|---|
| Agregar dos Lenovo desde el catálogo y un HP desde el detalle | Dos líneas y tres unidades en el contador. El total provisional fue S/ 7,398.80. |
| Subir, bajar y llegar al límite de stock | La cantidad y el contador se actualizan. El mínimo por línea es una unidad y el botón de incremento queda deshabilitado al llegar al stock conocido. |
| Quitar productos | Se actualizan unidades y total. Al quitar la última línea se muestra el estado vacío. |
| Recargar con almacenamiento inválido | JSON malformado y líneas incompatibles produjeron un carrito vacío y contador en cero. |

## Paso 09 · Pantalla del carrito y total provisional

**Alumno** · Michael Fernandez Camarena
**Código relevante** · [CartPage.jsx](frontend/src/pages/CartPage/CartPage.jsx), [cart.js](frontend/src/cart/cart.js) y [techstore.css](frontend/src/styles/techstore.css).

Cada línea muestra imagen, producto, precio unitario, cantidad y subtotal. Los cálculos usan céntimos enteros y el resultado se presenta en PEN. El total se marca como provisional y la pantalla indica que el servidor confirmará el precio y el stock definitivos.

![Carrito después de recargar, con dos líneas, cinco unidades y el total conservado](evidencias/09-carrito-persistente.png)

| Caso | Resultado observado |
|---|---|
| Editar cantidades y recargar `/cart` | Chrome restauró tres Lenovo y dos HP, con subtotales de S/ 6,899.70 y S/ 5,598.00. El contador siguió en cinco y el total provisional en S/ 12,497.70. |
| Usar el carrito en pantalla estrecha | Sin desbordamiento horizontal a 600, 390 y 320 px. |
| Elegir Confirmar compra sin sesión | Redirección a Ingresar con `/checkout` como destino. |
| Comparar el catálogo antes y después del recorrido | Los registros y sus existencias coincidieron por completo. |

**Verificación de la fase 04** · 69 pruebas de Node aprobadas, incluidas 5 del carrito, 9 comprobaciones del carrito en navegador y 28 regresiones del catálogo en navegador. La compilación de React terminó correctamente.

## Paso 10 · Crear pedidos, descontar stock y consultar el historial

**Alumno** · Michael Fernandez Camarena
**Código relevante** · [orders/serializers.py](backend/orders/serializers.py), [orders/services.py](backend/orders/services.py), [orders/views.py](backend/orders/views.py), [orderService.js](frontend/src/services/orderService.js), [CheckoutPage.jsx](frontend/src/pages/CheckoutPage/CheckoutPage.jsx) y [OrdersPage.jsx](frontend/src/pages/OrdersPage/OrdersPage.jsx).

React envía únicamente el identificador del producto y la cantidad. Django toma el propietario del token, guarda el estado inicial `pending` y calcula con `Decimal` los precios históricos, los subtotales y el total definitivo.

```python
updated = Product.objects.filter(pk=product_id, stock__gte=quantity).update(
    stock=F('stock') - quantity
)
```

El descuento condicionado se ejecuta dentro de `transaction.atomic()`. Si alguna línea carece de existencias o el producto ya no existe, se revierten los descuentos anteriores. Mientras el servidor responde, React bloquea un segundo envío. El carrito conserva las líneas ante un fallo y retira las unidades compradas al recibir el pedido. Al volver al catálogo, React consulta las existencias actualizadas.

![Mis pedidos con el pedido pendiente, sus líneas y el total definitivo](evidencias/10-pedido-creado.png)

| Caso | Resultado observado |
|---|---|
| Confirmación con dos Lenovo IdeaPad y un HP Pavilion | `201`, un pedido `pending`, carrito vacío y total definitivo de S/ 7,398.80. El historial devolvió `200` y mostró fecha, cantidades y precios históricos. |
| Stock después de comprar | Lenovo IdeaPad pasó de 12 a 10 y HP Pavilion de 8 a 7. El catálogo mostró el stock actualizado. |
| Enviar dos veces mientras la primera petición estaba pendiente | Chrome emitió un único `POST` y el historial mostró un solo pedido. |
| Cantidad superior al stock disponible en la segunda línea | `409`. Se revirtió el descuento de la primera línea, el historial siguió vacío y la interfaz conservó el carrito con un mensaje de stock insuficiente. |
| Cantidades inválidas, líneas repetidas o producto inexistente | Las pruebas de Django confirmaron `400` y una transacción sin efectos parciales. |
| Precio, usuario y estado enviados por el cliente | La prueba confirmó que Django usó el precio del catálogo, el propietario autenticado y el estado `pending`. Cambiar después el precio del catálogo conservó el monto histórico. |

La captura se obtuvo con una cuenta temporal. Al terminar se retiraron el pedido y las cuentas de prueba creadas durante la verificación, y se restauró el stock original. Las cuentas `cliente01` y `cliente02` se conservaron.

**Verificación de la fase 05** · 111 pruebas de Django, 69 de Node, 11 de integración del catálogo y 28 regresiones del catálogo en Chrome. Pasaron la compilación de React, `django check` y la comprobación de migraciones.

## Paso 11 · Última unidad, rechazo y concurrencia

**Alumno** · Michael Fernandez Camarena
**Código relevante** · [orders/services.py](backend/orders/services.py), [orders/tests.py](backend/orders/tests.py) y [CheckoutPage.jsx](frontend/src/pages/CheckoutPage/CheckoutPage.jsx).

Se preparó un producto temporal con precio de S/ 79.90 y stock de una unidad. `cliente02` agregó esa unidad al carrito en Chrome. Luego se enviaron dos pedidos consecutivos a la API real, primero con `cliente01` y después con `cliente02`. La primera captura muestra los estados y campos reales de las respuestas y el stock consultado al finalizar.

![Pedidos consecutivos con HTTP 201 y HTTP 409, stock final cero y un pedido exitoso](evidencias/11-ultima-unidad-api.png)

Se intentó confirmar en React la unidad que ya estaba en el carrito de `cliente02`. Django respondió `409`. La interfaz mostró el aviso de stock insuficiente y conservó la línea, el contador en una unidad y el total provisional.

![React muestra el error real de stock insuficiente y conserva una unidad en el carrito](evidencias/12-stock-insuficiente-interfaz.png)

| Caso | Resultado esperado | Resultado observado |
|---|---|---|
| Dos pedidos consecutivos por la última unidad | Primero `201`, segundo `409`, stock 0 y un pedido | `cliente01` recibió `201` con un pedido `pending` por S/ 79.90. `cliente02` recibió `409`. Stock final 0 y un solo pedido nuevo con una línea. |
| Confirmación desde un carrito con stock desactualizado | `409` y carrito conservado | React mostró el error real y mantuvo una unidad en pantalla y en `localStorage`. |
| Dos solicitudes sobre la última unidad | Una compra completa, un rechazo y stock 0 | En cada una de las cinco rondas finales se obtuvieron `201` y `409`, exactamente un pedido nuevo con una línea y stock 0. |
| Historial de `cliente01` y `cliente02` | Cada cuenta recibe sus propios pedidos | El pedido consecutivo apareció solo en el historial de `cliente01`. En las rondas concurrentes, cada pedido nuevo apareció solo para su propietario. |
| Consultar o crear un pedido sin token | `401` en ambos métodos | `GET` y `POST` devolvieron `401`. |
| Modificar el precio del catálogo después de comprar | El historial conserva el precio de compra | El precio actual pasó de S/ 79.90 a S/ 91.25. El precio unitario y el total históricos siguieron en S/ 79.90. |
| Simular un error al insertar líneas | Revertir el pedido y todos los descuentos | La prueba de Django confirmó que se restauraron las dos existencias y quedaron cero pedidos y cero líneas de prueba. |

En cada ronda concurrente se abrió un par de conexiones TCP independientes, se esperó a que ambas estuvieran listas y se enviaron los cuerpos de las dos solicitudes juntos. En la ejecución final, `cliente01` obtuvo tres compras y `cliente02` obtuvo dos. Se comprobó cada pedido confirmado en el historial, junto con su única línea y cantidad de una unidad. Las respuestas observadas fueron solo `201` y `409`, sin sobreventa, stock negativo ni pedidos parciales.

El primer recorrido también pasó las cinco rondas de concurrencia. La regresión posterior del carrito detectó un fallo al cerrar el proceso de Chrome en Windows, después de pasar sus nueve comprobaciones. Se corrigió el helper de cierre para esperar la notificación de salida del proceso cuando Chrome se cierra durante la enumeración de `taskkill`. El recorrido y las regresiones se repitieron.

Se retiraron el producto, los pedidos y las credenciales temporales de prueba. Se comprobó que el catálogo y ambos historiales volvieron a sus valores iniciales. Las cuentas `cliente01` y `cliente02` se conservaron.

**Verificación de la fase 06** · 113 pruebas de Django, 69 de Node, 9 comprobaciones del carrito en Chrome, 11 de integración del catálogo y 28 regresiones del catálogo en Chrome. Pasaron la compilación de React, `django check` y la comprobación de migraciones.

## Paso 12 · Responsabilidades del cliente y del servidor

**Alumno** · Michael Fernandez Camarena
**Código relevante** · [CartProvider.jsx](frontend/src/cart/CartProvider.jsx), [cart.js](frontend/src/cart/cart.js), [CheckoutPage.jsx](frontend/src/pages/CheckoutPage/CheckoutPage.jsx), [orders/services.py](backend/orders/services.py), [orders/serializers.py](backend/orders/serializers.py) y [orders/views.py](backend/orders/views.py).

| Actividad | Cliente · React | Servidor · Django y DRF |
|---|---|---|
| Catálogo y disponibilidad | Muestra productos, precio y stock conocidos. Usa esos datos para limitar cantidades y orientar al comprador. | Publica las lecturas del catálogo, autoriza escrituras del personal y mantiene el stock real en SQLite. |
| Carrito | Comparte las líneas con Context API, guarda una copia local y muestra el total provisional. Envía identificadores de producto y cantidades. | Valida nuevamente los productos y cantidades al confirmar y aplica el inventario disponible en ese momento. |
| Autenticación e historial | Muestra identidad, envía el token a solicitudes protegidas de la API y guía al usuario al ingreso cuando corresponde. | Valida el token, toma el propietario de la solicitud autenticada y filtra el historial por ese propietario. |
| Compra y stock | Bloquea envíos repetidos mientras espera, conserva las líneas ante errores y retira las unidades compradas al confirmar el pedido. | Calcula el total con `Decimal`, guarda los precios históricos, crea el pedido `pending` y descuenta el stock en una única transacción. |

El carrito activo vive en la memoria de React. Un único proveedor de Context API comparte cantidades y contador con catálogo, detalle, cabecera y confirmación sin pasar el estado de componente en componente. `localStorage` conserva una copia bajo `lab14-dea:cart`. Al recargar, React reconstruye el carrito con entradas válidas, limita cantidades al último stock conocido y recupera el estado vacío si el JSON es inválido.

El stock se descuenta al crear el pedido porque agregar al carrito expresa intención y varios compradores pueden tener el mismo producto. Reservarlo en cada carrito reduciría la disponibilidad por compras abandonadas. Al confirmar, Django actualiza cada producto solo si `stock >= quantity` y ejecuta `F('stock') - quantity` directamente en SQLite. El primer paso de la transacción es una escritura condicionada. SQLite serializa las escrituras y la condición se aplica al stock disponible para cada intento. Si falla una línea o el guardado del pedido, `transaction.atomic()` revierte todas las operaciones de ese pedido. El precio queda registrado en cada línea para el historial.

| Caso de verificación | Resultado observado |
|---|---|
| Recargar cinco unidades | Se recuperaron las mismas cantidades, los subtotales y el total provisional de S/ 12,497.70. [Evidencia](evidencias/09-carrito-persistente.png) |
| Confirmar dos veces de forma consecutiva una única unidad | `201` y `409`, un pedido y stock 0. React mantuvo el carrito del comprador rechazado. [API](evidencias/11-ultima-unidad-api.png) · [React](evidencias/12-stock-insuficiente-interfaz.png) |
| Enviar dos solicitudes simultáneas en cada una de cinco rondas | Un `201` y un `409` en cada ronda. Cada pedido confirmado tuvo una única línea y stock final 0. El paso 11 registra el procedimiento y los resultados. |

## Paso 13 · Preparación de la entrega y publicación

**Alumno** · Michael Fernandez Camarena
**Archivos relevantes** · [README.md](README.md), [.gitignore](.gitignore), [requirements.txt](backend/requirements.txt), [package-lock.json](frontend/package-lock.json) y [vite.config.js](frontend/vite.config.js).

La entrega reúne backend y frontend, requisitos e instalación, pruebas y evidencias. Los resultados funcionales del paso 11 y las conclusiones quedan en este documento. El destino previsto es la carpeta [Lab14-DEA en GitHub](https://github.com/mfernandezc-dev/DEA-2026-2/tree/main/Lab14-DEA).

### Procedimiento de publicación

1. Desde la raíz del repositorio, comprobar la rama `main`, el remoto `origin` y el último commit de `refs/heads/main` con `git ls-remote --exit-code origin refs/heads/main`. Verificar que el índice esté vacío y que el estado de los laboratorios anteriores coincida con el inicial.
2. Ejecutar `git add -- Lab14-DEA/`. Revisar `git diff --cached --name-only` y `git diff --cached --check`. Confirmar que solo se preparó contenido de Lab14 y que el inventario incluye los dos documentos, el código y las 13 imágenes.
3. Si las verificaciones pasan, ejecutar `git commit -m "Lab14-DEA: implementacion de componentes de comercio electronico"` y luego `git push origin main`.
4. Comparar el hash de `HEAD` con el de `refs/heads/main` en `origin` y comprobar en GitHub el README, el entregable y las 13 capturas antes de entregar el enlace en el campus virtual.

La interfaz actual se identifica como Laboratorio 14. Las capturas 05 a 10 y 12 registran pruebas anteriores a esa corrección y muestran el rótulo de pie de página que se heredó del proyecto base. Se conservaron como registro de los resultados observados.

![Explorador de Visual Studio Code con la estructura real de Lab14-DEA](evidencias/13-estructura-proyecto.png)

| Caso de verificación | Resultado |
|---|---|
| Preparar un entorno local | El README documenta Python, Node.js, npm, instalación, migraciones, carga del catálogo y arranque en los puertos 8001 y 5174. |
| Revisar el contenido entregable | El proyecto contiene código, migraciones, dependencias declaradas, pruebas y evidencias. Se verificaron las 13 capturas enlazadas. Git excluye entornos instalados, bases locales, archivos de credenciales y tokens, cachés y temporales. |
| Comprobar la identificación de Lab14 y el catálogo | La compilación de React, 11 comprobaciones de integración y 28 regresiones en Chrome pasaron después de corregir los rótulos heredados. |
| Publicar y entregar | La validación posterior al push debe confirmar el hash remoto y los archivos de Lab14. La entrega en el campus virtual queda a cargo del alumno. |

### Criterios de evaluación

| Criterio de la guía | Verificación en Lab14 |
|---|---|
| Base de datos, rutas, vistas y plantillas de la tienda · 5 puntos | Modelos y migraciones de catálogo y pedidos, Admin con líneas, API DRF y pantallas React para catálogo, detalle, carrito, confirmación e historial. Pasos 1, 2, 7, 9 y 10. |
| Punto de ingreso e identidad en el cliente · 5 puntos | Ruta de ingreso operativa con DRF TokenAuthentication, pruebas REST y sesión React con identidad visible en cabecera. Pasos 3 a 7. |
| Carrito compartido y persistente · 5 puntos | Context API, contador de unidades y recuperación mediante `localStorage` después de recargar. Pasos 8 y 9. |
| Repositorio de la tienda y observaciones · 5 puntos | Código, README, pruebas, evidencias, análisis de concurrencia y conclusiones consolidados. El paso 13 identifica el destino y las verificaciones de publicación. |

### Conclusiones técnicas

1. Los guardas de React orientan la navegación y Django controla el acceso a los pedidos mediante el token y el propietario autenticado.
2. Context API mantiene un único estado de carrito entre pantallas y `localStorage` recupera la selección después de una recarga.
3. Guardar el precio unitario con `Decimal` conserva los importes históricos cuando cambia el catálogo.
4. La actualización condicionada dentro de la transacción permite adjudicar una última unidad a un solo pedido y revertir descuentos ante un fallo.
5. Una prueba integral debe verificar en conjunto los códigos HTTP, el estado persistido y la respuesta visible para el comprador.
