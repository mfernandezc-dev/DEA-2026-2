# Laboratorio 15 · Seguridad en TechStore

TechStore es una tienda de demostración de TECSUP que reutiliza Lab14-DEA. El laboratorio protege la administración del catálogo y los pedidos con JWT, conserva el catálogo y el carrito públicos y verifica la configuración de seguridad. El servidor calcula los importes y controla el inventario.

## Tecnologías y estructura

| Capa | Versiones verificadas |
| --- | --- |
| Backend | Python 3.14.3, Django 5.2.17, Django REST Framework 3.18.2, Simple JWT 5.5.1 |
| Frontend | Node.js 24.15.0, npm 11.12.1, React 19.3.1, Axios 1.21.1, Vite 8.3.6 |
| Persistencia | SQLite 3.50.4, incluida en el runtime de Python |

```mermaid
flowchart LR
    U[Navegador] --> R[React y rutas de TechStore]
    R --> A[Axios · tokens en memoria]
    A -->|HTTP y Bearer para rutas protegidas| D[Django REST Framework]
    D --> J[Simple JWT]
    D --> O[ORM · catálogo y pedidos]
    O --> S[(SQLite)]
```

- `backend/config/` reúne los ajustes y el enrutado. `backend/accounts/` contiene validación de credenciales, límites JWT y usuarios sintéticos.
- `backend/catalog/`, `backend/orders/` y `backend/quiz/` incluyen modelos, migraciones, vistas y pruebas.
- `frontend/src/` contiene la interfaz, los servicios Axios, la sesión y el carrito. `frontend/tests/` contiene las suites unitarias, de integración y Chromium.
- `evidencias/` contiene los informes por fase y las capturas verificadas.

## Instalación local

Requisitos previos: PowerShell 7, Python 3.12 o superior, Node.js compatible con Vite 8 (20.19+ o 22.12+) y npm. Para las suites de navegador se requiere Chrome o Edge. Parte de una copia nueva del repositorio que contenga la carpeta `Lab15-DEA`.

Desde `Lab15-DEA`, abre una terminal PowerShell para preparar e iniciar Django. El bloque crea `backend/.env` solo si falta. Los valores privados aleatorios se escriben directamente en el archivo local ignorado por Git.

```powershell
Set-Location backend
if (-not (Test-Path .env)) {
    $privateNames = @(
        'DJANGO_SECRET_KEY', 'DJANGO_JWT_SIGNING_KEY',
        'LAB15_CUSTOMER_A_PASSWORD', 'LAB15_CUSTOMER_B_PASSWORD',
        'LAB15_STORE_STAFF_PASSWORD'
    )
    Get-Content .env.example | ForEach-Object {
        $name = ($_ -split '=', 2)[0]
        if ($name -in $privateNames) {
            $value = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(48))
            "$name=$value"
        } else {
            $_
        }
    } | Set-Content -Encoding utf8 .env
}
. ./load-local-env.ps1
python -m venv .venv
$labPython = '.venv/Scripts/python.exe'
& $labPython -m pip install -r requirements.txt
& $labPython manage.py migrate
& $labPython manage.py check
& $labPython manage.py seed_catalog
& $labPython manage.py seed_demo
& $labPython manage.py seed_jwt_users
& $labPython manage.py runserver 127.0.0.1:8015
```

La carga crea tres categorías, ocho productos, dos exámenes y doce preguntas. Las cuentas sintéticas son `lab15-customer-a`, `lab15-customer-b` y `lab15-store-staff`. Sus contraseñas quedan en tu `backend/.env`. Carga ese archivo en cada nueva terminal de Django. SQLite usa `backend/db.sqlite3` si `DJANGO_DB_PATH` queda vacío.

Desde `Lab15-DEA`, abre otra terminal para React.

```powershell
Set-Location frontend
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm.cmd ci
npm.cmd run dev
```

El cliente usa `VITE_API_BASE_URL`, la única variable de la plantilla pública de Vite. Django usa listas explícitas de hosts y orígenes CORS y CSRF y exige clave y hosts con `DJANGO_DEBUG` desactivado. Consulta las plantillas [de Django](backend/.env.example) y [de React](frontend/.env.example).

- [Catálogo](http://localhost:5185/catalog), [carrito](http://localhost:5185/cart), [ingreso](http://localhost:5185/login) y [pedidos](http://localhost:5185/orders).
- [API Django](http://127.0.0.1:8015/api/) y [Django Admin](http://127.0.0.1:8015/admin/). El administrador nativo requiere una cuenta autorizada de Django.

## API y permisos

| Recurso | Método | Anónimo | Cliente con JWT | Personal con JWT |
| --- | --- | --- | --- | --- |
| `/api/token/` | POST con credenciales | Emite access, refresh e identidad con credenciales válidas | Igual | Igual |
| `/api/token/refresh/` | POST con refresh | Emite access nuevo con refresh vigente | Igual | Igual |
| `/api/categories/`, `/api/products/` y detalles | GET, HEAD, OPTIONS | Lectura pública | Lectura | Lectura |
| Colecciones de categorías y productos | POST | 401 | 403 | 201 con datos válidos |
| Detalles de categorías y productos | PUT, PATCH, DELETE | 401 | 403 | 200 en edición y 204 en eliminación válida |
| `/api/orders/` | GET, POST | 401 | 200 para historial propio y 201 al crear | Mismos permisos que cliente |
| `/api/orders/<id>/` | GET, HEAD | 401 | 200 propio, 404 ajeno | 200 propio, 404 ajeno |
| `/api/`, `/api/exams/`, `/api/questions/`, `/api/options/` | Métodos habilitados en cada recurso | 401 | Requiere JWT | Requiere JWT |

El detalle de pedidos admite lectura. La creación toma el propietario de la identidad autenticada, consulta precios de catálogo y guarda los precios de cada línea. Calcula totales con `Decimal` y descuenta stock dentro de una transacción. Las cantidades inválidas o el stock insuficiente dejan intactos los datos.

## Flujo JWT

React envía las credenciales por el formulario. Axios conserva access y refresh en memoria y adjunta `Authorization: Bearer <access>` solo a peticiones protegidas de la API propia. El acceso dura cinco minutos y el refresh un día. Ante un `401` autenticado, las peticiones simultáneas comparten una renovación y cada solicitud se reintenta una vez. Un `403` queda fuera del flujo de renovación. El cierre manual, una recarga completa o una renovación fallida finalizan la sesión. El carrito permanece disponible.

```mermaid
sequenceDiagram
    participant R as React
    participant A as Axios
    participant D as Django
    R->>A: Ingresar
    A->>D: POST /api/token/
    D-->>A: Access, refresh e identidad
    A-->>R: Identidad para la interfaz
    R->>A: Consultar pedidos
    A->>D: GET con Bearer
    D-->>A: 401 si expiró el access
    A->>D: POST /api/token/refresh/
    alt Refresh válido
        D-->>A: Access nuevo
        A->>D: Reintentar una vez
        D-->>A: Pedidos de la cuenta
        A-->>R: Mostrar pedidos
    else Renovación rechazada
        A-->>R: Limpiar sesión y volver al ingreso
    end
```

La emisión se limita a 20 solicitudes por minuto y la renovación a 60 por minuto por dirección de conexión y proceso.

## Verificación y auditoría

La validación final aprobó **131 pruebas de Django, 76 unitarias de frontend y 216 casos de navegador e integración**. Django check, migraciones y build de React quedaron verificados. Lint conserva una advertencia heredada de Fast Refresh. Las auditorías finales de Python y npm devolvieron cero avisos conocidos. Las 27 comprobaciones de la auditoría se distribuyen en 20 que cumplen, 4 corregidas, 2 pendientes y 1 no verificable en localhost. La lista oficial de la semana 15 no estaba disponible.

Desde `backend`, con el entorno local cargado:

```powershell
. ./load-local-env.ps1
& .venv/Scripts/python.exe manage.py check
& .venv/Scripts/python.exe manage.py migrate --check
& .venv/Scripts/python.exe manage.py test
```

Desde `frontend`, usa cuentas y SQLite sintéticas para las suites con escrituras. Carga las variables de prueba mediante `. ../backend/load-local-env.ps1`. Si agrupas suites sobre la misma conexión, separa sus ventanas de autenticación o reinicia solo el proceso Django del entorno de pruebas.

```powershell
node --test tests/cart.test.mjs tests/auth.test.mjs tests/catalogServices.test.mjs tests/catalogUi.test.mjs tests/exams.test.mjs tests/movieAdapter.test.mjs tests/requestAudit.test.mjs
npm.cmd test
npm.cmd run test:integration
npm.cmd run test:integration:fixture
npm.cmd run test:catalog:integration
npm.cmd run test:catalog:browser
node tests/cart.browser.mjs
npm.cmd run build
npm.cmd run lint
npm.cmd audit
```

Para caducidad en Chromium, el perfil `config.browser_test_settings` usa una clave y una SQLite distintas, con acceso de siete segundos. Desde `backend`, con el entorno local cargado:

```powershell
$env:LAB15_PHASE03_TEST_DIR = Join-Path (Resolve-Path ..) ".runtime/auth-browser-$([Guid]::NewGuid().ToString('N'))"
New-Item -ItemType Directory -Path $env:LAB15_PHASE03_TEST_DIR -Force | Out-Null
$labPython = '.venv/Scripts/python.exe'
& $labPython manage.py migrate --settings=config.browser_test_settings
& $labPython manage.py seed_catalog --settings=config.browser_test_settings
& $labPython manage.py seed_jwt_users --settings=config.browser_test_settings
& $labPython manage.py runserver 127.0.0.1:8016 --noreload --settings=config.browser_test_settings
```

Desde otra terminal en `frontend`, define `$env:VITE_API_BASE_URL = 'http://127.0.0.1:8016/api/'` y ejecuta `npm.cmd run dev -- --port 5187`. En una tercera terminal desde `frontend`, carga las variables de prueba y ejecuta `npm.cmd run test:auth:browser`.

El entorno está validado en localhost. Quedan por comprobar TLS y proxy en el despliegue y por evaluar la revocación central y los límites compartidos. La publicación en GitHub se verifica en la Fase 07. La entrega manual en el campus virtual sigue pendiente.

## Capturas seleccionadas

### Preparación y navegación pública

Estructura de Lab15 en Visual Studio Code y catálogo accesible sin cuenta.

![Estructura del proyecto en Visual Studio Code](evidencias/01-preparacion/01-estructura-editor.jpg)
![Catálogo público con productos de prueba](evidencias/03-autenticacion-frontend/01-catalogo-publico.png)

### Autenticación y roles

El formulario muestra el rechazo de credenciales incorrectas. Una cuenta válida conserva el carrito y puede confirmar la compra. El tráfico verificado muestra la renovación compartida y los permisos por rol.

![Formulario de inicio de sesión](evidencias/03-autenticacion-frontend/02-formulario-login.png)
![Sesión autenticada en confirmación de compra](evidencias/03-autenticacion-frontend/03-sesion-autenticada.png)
![Intercepción Bearer y renovación con valores ocultos](evidencias/03-autenticacion-frontend/05-interceptor-renovacion.png)
![Respuestas HTTP de catálogo por rol](evidencias/02-autenticacion-permisos/04-catalogo-permisos-por-rol.png)

### Pedidos y auditoría

Las mediciones muestran importes derivados por el servidor, aislamiento por propietario, actualización de dependencias y resultados de pruebas.

![Importes comprobados en SQLite](evidencias/04-seguridad-pedidos/02-importes-despues.png)
![Detalle propio, ajeno y anónimo](evidencias/04-seguridad-pedidos/04-propiedad-despues.png)
![Auditoría de dependencias antes y después](evidencias/05-auditoria-seguridad/06-dependencias.png)
![Resultados de pruebas de la fase de auditoría](evidencias/05-auditoria-seguridad/07-pruebas-finales.png)

[Entregable académico](ENTREGABLE-LAB15.md) · [Informe de auditoría](AUDITORIA-SEGURIDAD.md) · [Validación final e inventario](evidencias/06-validacion-final/FASE06.md)
