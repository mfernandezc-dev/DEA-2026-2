# Fase 02 · Autenticación JWT y permisos del backend

**TECSUP · Lab15-DEA · 2 de diciembre de 2026**

## Configuración

Django REST Framework usa `JWTAuthentication` e `IsAuthenticated` por defecto. Simple JWT 5.5.1 acepta `Authorization: Bearer <access>`. La vigencia se comprobó sobre los tokens emitidos y verificados mediante la diferencia entre `exp` e `iat`: 300 segundos para el token de acceso y 86 400 segundos para el token de renovación. La firma usa `DJANGO_JWT_SIGNING_KEY` cuando está definida y la configuración de Django como respaldo. [Configuración de Simple JWT 5.5.1](https://django-rest-framework-simplejwt.readthedocs.io/en/stable/settings.html)

El administrador nativo usa las sesiones de Django y su página de acceso devolvió 200. Las pruebas de backend comprobaron el acceso con sesión a las páginas administrativas de pedidos. Una sesión de Django por sí sola obtuvo 401 en la API de pedidos.

El comando `seed_jwt_users` preparó dos clientes con `is_staff=False` y un miembro del personal con `is_staff=True`. Lee las contraseñas de las variables documentadas en `backend/.env.example`. En la verificación aislada se ejecutó dos veces con los mismos valores. Los roles se verificaron en la base local y a través de las respuestas de autenticación. Los valores generados quedaron en `.runtime/phase02-local.json`, ignorado por Git.

## Endpoints

| Método y ruta | Vista de Simple JWT | Contrato |
| --- | --- | --- |
| `POST /api/token/` | `TokenObtainPairView` | Recibe usuario y contraseña. Devuelve `access`, `refresh` e identidad pública de solo lectura en `user`. |
| `POST /api/token/refresh/` | `TokenRefreshView` | Recibe un `refresh` vigente. Devuelve un `access` nuevo. |

Las dos respuestas usan `Cache-Control: no-store`. El serializador de emisión conserva la validación de credenciales y los campos públicos de identidad. La ruta anterior `/api/auth/login/` se retiró y devolvió 404.

## Matriz de permisos

| Recurso | Métodos | Anónimo | Cliente A o B con JWT | Personal con JWT |
| --- | --- | --- | --- | --- |
| Productos y categorías, listado y detalle existentes | GET, HEAD, OPTIONS | 200 | Permitido | Permitido |
| Productos y categorías, colección | POST | 401 | 403 | 201 con datos válidos |
| Productos y categorías, detalle | PUT, PATCH | 401 | 403 | 200 con datos válidos |
| Productos y categorías, detalle | DELETE | 401 | 403 | 204 para recursos sin relaciones protegidas |
| Pedidos | GET | 401 | 200 | Permitido |
| Pedidos | POST | 401 | 201 con datos válidos | Permitido |
| Pedidos | HEAD, OPTIONS | 401 | Permitido | Permitido |
| Pedidos | PUT, PATCH, DELETE | 401 | Método sin implementar | Método sin implementar |
| Exámenes, preguntas y opciones | Lectura y escritura | 401 | Requiere JWT | Requiere JWT |
| Raíz de la API | GET | 401 | Permitido | Permitido |

`PublicReadStaffWrite` concentra la política del catálogo para ambos recursos. Pedidos y la API de exámenes heredan la política global. La revisión del enrutado de pedidos encontró un listado y una creación. No existe una acción de cancelación en esta versión. Los campos `is_staff` e `is_superuser` enviados al emitir el token o al intentar escribir en el catálogo no modificaron los roles en la base y la escritura de cliente devolvió 403.

## Pruebas HTTP y automatizadas

Se ejecutaron 76 comprobaciones con un cliente REST externo contra un proceso Django separado, con escucha exclusiva en `127.0.0.1`. Se usaron una SQLite y un directorio de archivos temporales para el CRUD y el pedido. El servidor de trabajo quedó en `127.0.0.1:8015` y conservó el pedido local de la Fase 01.

| Caso | Esperado | Obtenido |
| --- | --- | --- |
| Credenciales válidas para los tres roles | 200, acceso y renovación presentes | 200 para los tres |
| Credenciales incorrectas | 401 | 401 |
| Renovación válida y uso del nuevo acceso | 200, acceso distinto y válido | 200 en renovación y 200 en pedidos |
| Renovación inválida, vencida o con un token de acceso | 401 | 401 en cada caso |
| Acceso inválido, vencido o con firma alterada | 401 | 401 en cada caso |
| Pedidos sin token | 401 | 401 en GET, HEAD, OPTIONS, POST, PUT, PATCH y DELETE |
| Creación y listado autenticado del pedido de prueba | 201 / 200 | 201 / 200, pedido presente |
| Lectura pública de productos y categorías | 200 | 200 en GET, HEAD y OPTIONS de listados y detalles probados |
| Escritura anónima en productos y categorías | 401 | 401 en POST, PUT, PATCH y DELETE |
| Escritura de cliente A o B | 403 | 403 en POST, PUT, PATCH y DELETE |
| Escritura de personal | 201 / 200 / 200 / 204 | 201 / 200 / 200 / 204 en productos y categorías |
| Acceso anónimo a recursos de exámenes | 401 | 401 en el listado de exámenes, preguntas y opciones |
| Acceso autenticado a recursos de exámenes | 200 | 200 en los tres listados |

`manage.py test` ejecutó **120 pruebas, 120 aprobadas y 0 fallidas**. Las regresiones heredadas de autenticación se adaptaron a JWT. Las del catálogo, pedidos, administrador y exámenes conservaron las comprobaciones funcionales. `manage.py check` informó cero incidencias y `makemigrations --check --dry-run` confirmó cero cambios pendientes.

## Archivos y evidencias

- `backend/config/settings.py` y `backend/config/api_urls.py` configuran autenticación, permisos globales y rutas.
- `backend/accounts/serializers.py` valida la emisión y conserva la identidad pública. Se retiraron `backend/accounts/urls.py` y `backend/accounts/views.py`, que servían el login anterior.
- `backend/catalog/views.py` define el permiso compartido. `backend/orders/views.py` hereda la configuración global.
- `backend/accounts/management/` contiene `seed_jwt_users`. `backend/.env.example` y `README.md` documentan el entorno.
- `backend/accounts/tests.py`, `backend/catalog/test_api.py`, `backend/orders/tests.py` y `backend/quiz/tests.py` verifican JWT y las reglas por recurso, método y rol.

1. [Configuración de JWT, rutas y permisos](01-configuracion-jwt-permisos.png)
2. [Emisión, renovación, caducidad y rechazo de tokens, con valores ocultos](02-emision-renovacion-caducidad.png)
3. [Pedidos 401, 201 y 200, catálogo público y rutas heredadas](03-pedidos-y-catalogo-publico.png)
4. [Escritura 401 y 403, y operaciones exitosas de personal](04-catalogo-permisos-por-rol.png)
5. [Pruebas automatizadas y Django check](05-pruebas-backend.png)

## Git y siguientes fases

Rama `main`, `HEAD` en `4372f7f`. Coincidió el estado de Git fuera de Lab15-DEA antes y después. Los archivos candidatos a Git se revisaron para detectar valores locales de credenciales y JWT. Sin ramas nuevas, commits ni push.

**Fase 02 completada.** La Fase 03 queda pendiente de adaptar React al nuevo contrato, incluidas las llamadas autenticadas y la renovación. En la Fase 04 corresponden las auditorías de totales y propiedad de pedidos. La revisión de rutas confirmó que el historial filtra por usuario y que pedidos no tiene rutas de detalle ni cancelación.
