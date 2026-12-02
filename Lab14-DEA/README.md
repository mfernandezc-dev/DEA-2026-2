# Laboratorio 14 · Componentes de una aplicación de comercio electrónico

**Michael Fernandez Camarena · TECSUP · Desarrollo de Aplicaciones Empresariales · 2026-2**

TechStore reutiliza el catálogo, la interfaz React y el módulo heredado de Lab13-DEA desde el commit `9a8d316`. Incluye ingreso por token, carrito persistente, creación de pedidos con actualización de stock e historial de compras.

## Arquitectura y tecnologías

| Capa | Tecnologías | Responsabilidad |
|---|---|---|
| Interfaz | React, Vite y Axios | Navegación, sesión, catálogo y carrito compartido con Context API y `localStorage`. |
| API y administración | Django, Django REST Framework y Django Admin | Autenticación por token, permisos del catálogo y gestión de pedidos. |
| Persistencia | SQLite | Inventario, pedidos y precios históricos. El servidor valida el stock y aplica el descuento en una transacción. |

## Requisitos

- Python 3.14 y Node.js 24 con npm.
- Chrome o Edge para las pruebas de navegador. Si el ejecutable está en una ruta distinta a la habitual, configura `CHROME_PATH`.

## Backend

Ejecuta estos comandos en PowerShell desde `Lab14-DEA`.

```powershell
Set-Location backend
python -m venv .venv
$env:PIP_CACHE_DIR = Join-Path (Get-Location) '.pip-cache'
$labPython = '.\.venv\Scripts\python.exe'
& $labPython -m pip install -r requirements.txt
& $labPython manage.py migrate
& $labPython manage.py seed_catalog
& $labPython manage.py check
& $labPython manage.py runserver 127.0.0.1:8001
```

`seed_catalog` crea 3 categorías, 8 productos y sus imágenes dentro de esta copia. SQLite usa `backend/db.sqlite3` y Django guarda las imágenes en `backend/media/`. CORS admite `http://localhost:5174` y `http://127.0.0.1:5174` de forma predeterminada. Las plantillas `.env.example` documentan variables para exportar en la consola.

## Frontend

Abre otra terminal en `Lab14-DEA`.

```powershell
Set-Location frontend
npm ci --cache .npm-cache
npm run dev
```

- [TechStore](http://localhost:5174/) muestra el catálogo, la búsqueda y los filtros. El personal autenticado puede gestionar productos.
- [API de Django](http://127.0.0.1:8001/api/) sirve el catálogo y los recursos heredados.
- [Django Admin](http://127.0.0.1:8001/admin/) permite consultar pedidos y sus líneas con una cuenta local de personal. Para crear una cuenta propia de desarrollo, ejecuta `& $labPython manage.py createsuperuser` en el backend y sigue las indicaciones interactivas.

## Ingreso en la API

`POST /api/auth/login/` recibe un objeto JSON con `username` y `password`. Con una cuenta activa devuelve `200`, la identidad pública del usuario y el token de DRF. Si falta un campo o llega un valor inválido, responde `400`. Las credenciales incorrectas y las cuentas inactivas reciben el mismo mensaje genérico y un `401`.

El token se genera en el primer ingreso y se reutiliza en los siguientes. Para las solicitudes autenticadas, usa el encabezado `Authorization: Token <token>`. En Django Admin, las sesiones de Django siguen gestionando el ingreso del personal.

Las cuentas `cliente01` y `cliente02` se prepararon en Django Admin como usuarios de prueba activos y sin permisos administrativos. En una base nueva, crea las cuentas de prueba en Admin después de migrar. La comprobación REST con `cliente01` devolvió `200` con credenciales válidas y `401` con una contraseña incorrecta. El [entregable](ENTREGABLE-LAB14.md) reúne ambas capturas con el token oculto.

## Sesión y navegación en React

Abre [Ingresar](http://localhost:5174/login) y usa una cuenta de prueba local. La cabecera muestra el nombre registrado o, si está vacío, el nombre de usuario. La identidad y el token se restauran al recargar y se eliminan del navegador al cerrar sesión.

| Ruta | Comportamiento |
|---|---|
| `/`, `/catalog` | Catálogo público con búsqueda y filtros. Las cuentas de personal pueden crear, editar y eliminar productos. |
| `/products/:id` | Detalle público con imagen, descripción, precio y disponibilidad. |
| `/cart` | Carrito público con líneas, controles de cantidad, subtotales y total provisional. |
| `/login` | Formulario controlado con mensajes del servicio de ingreso. |
| `/checkout` | Confirmación de compra protegida. El pedido se crea a partir de los productos y cantidades del carrito. |
| `/orders` | Historial paginado del usuario autenticado, con estado, precios históricos y total definitivo. |

Axios adjunta `Authorization: Token …` cuando una petición marcada con `requiresAuth: true` apunta a la URL base de la API propia. Confirmar compra lleva al ingreso cuando falta sesión y conserva el destino.

## Carrito compartido

Agrega productos desde el catálogo o el detalle. Cada producto ocupa una línea y el contador de la cabecera suma sus unidades. En [Carrito](http://localhost:5174/cart) puedes aumentar o disminuir cantidades dentro del stock conocido, quitar líneas y consultar los importes en soles.

Context API comparte un único carrito en memoria entre la cabecera y las pantallas. Al cambiar sus líneas, React guarda una copia en `localStorage` bajo `lab14-dea:cart`. Al recargar, recupera y valida esa copia. Si el almacenamiento contiene JSON inválido, se recupera un carrito vacío. Django confirma el precio y el stock definitivos al crear el pedido.

## API de pedidos

`GET /api/orders/` devuelve el historial paginado del usuario autenticado. `POST /api/orders/` recibe `items` con `product_id` y `quantity`, y responde `201` con el pedido en estado `pending`. Ambos requieren `Authorization: Token <token>`.

El servidor toma los precios del catálogo y aplica todos los descuentos de stock en una sola transacción. Los datos inválidos o los productos inexistentes devuelven `400`, la falta de un token válido devuelve `401` y el stock insuficiente devuelve `409`. El carrito conserva las líneas si la compra falla.

Las lecturas de productos y categorías son públicas. Sus operaciones de escritura requieren una cuenta de personal. Django devuelve `409` al intentar eliminar un producto asociado a un pedido.

## Funcionalidades y evidencias visuales

### Pedidos en Django Admin

El personal puede consultar los datos del pedido y revisar sus líneas, cantidades y precios históricos en el mismo formulario.

![Pedido con dos líneas y total en Django Admin](evidencias/02-admin-pedido.png)

### Ingreso e identidad del usuario

La API devuelve `200` con la identidad y el token al autenticar una cuenta activa. La captura conserva el valor del token oculto.

![Ingreso exitoso en la API con el token oculto](evidencias/03-login-exitoso.png)

React muestra la identidad en la cabecera. Después del ingreso, el usuario vuelve a la ruta protegida que solicitó, en este caso **Mis pedidos**.

![Usuario cliente01 identificado en la cabecera de Mis pedidos](evidencias/06-identidad-usuario.png)

### Carrito compartido y persistente

Los productos agregados desde el catálogo y el detalle aparecen en el mismo carrito. La cabecera muestra tres unidades y el resumen presenta sus subtotales y un total provisional de **S/ 7,398.80**.

![Carrito compartido con dos líneas y tres unidades](evidencias/08-carrito-compartido.png)

Después de ajustar las cantidades y recargar, se conservaron las cinco unidades y el total provisional de **S/ 12,497.70**.

![Carrito restaurado tras recargar con cinco unidades y el mismo total](evidencias/09-carrito-persistente.png)

### Creación del pedido e historial

Al confirmar la compra, el servidor creó un pedido pendiente. **Mis pedidos** muestra la fecha, las cantidades, los precios históricos y el total definitivo de **S/ 7,398.80**.

![Pedido pendiente con sus dos líneas y el total definitivo](evidencias/10-pedido-creado.png)

### Rechazo por stock insuficiente

Cuando otro comprador adquirió la última unidad, la API devolvió `409`. React mostró el aviso y mantuvo el producto en el carrito.

![Confirmación de compra con error de stock y una unidad conservada en el carrito](evidencias/12-stock-insuficiente-interfaz.png)

El [entregable completo](ENTREGABLE-LAB14.md) reúne las 13 evidencias y los casos de prueba de cada paso.

## Verificación

```powershell
# En backend
& $labPython manage.py showmigrations accounts authtoken catalog orders quiz
& $labPython manage.py makemigrations --check --dry-run
& $labPython manage.py test accounts quiz catalog orders

# En frontend
npm run lint
npm run build
node --test tests/cart.test.mjs tests/auth.test.mjs tests/catalogServices.test.mjs tests/catalogUi.test.mjs tests/exams.test.mjs tests/movieAdapter.test.mjs tests/requestAudit.test.mjs

# Con ambos servidores de Lab14 activos, ejecutar estas suites en orden
npm run test:catalog:integration
npm run test:catalog:browser
node tests/cart.browser.mjs
npm test
npm run test:integration

# Prueba de Quiz con API de prueba y Vite temporal en el puerto 5175
npm run test:integration:fixture
```

Las suites de integración requieren los puertos de Lab14 y pueden crear y eliminar registros temporales. Para las regresiones del CRUD de catálogo, define `LAB14_TEST_STAFF_TOKEN` en la sesión de prueba con el token de una cuenta de personal de Lab14. Las capturas y los informes de pruebas están desactivados por defecto.

La regresión final registró **113 pruebas de Django, 69 de Node y 48 comprobaciones de integración y navegador**. También se verificó la compilación de React.

El [entregable](ENTREGABLE-LAB14.md) reúne los 13 pasos, resultados, evidencias y responsabilidades de React y Django. La prueba de última unidad obtuvo `201` y `409` con stock final cero. Las cinco rondas con dos conexiones independientes obtuvieron el mismo resultado por ronda. El paso 13 documenta el procedimiento de publicación y la comprobación del enlace para la entrega en el campus virtual.
