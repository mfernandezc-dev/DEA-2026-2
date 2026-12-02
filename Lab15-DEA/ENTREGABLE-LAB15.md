# Laboratorio 15 · Seguridad en una aplicación de comercio electrónico

| Dato | Información |
| --- | --- |
| Alumno | Michael Fernandez Camarena |
| Institución | TECSUP |
| Carrera | Diseño y Desarrollo de Software |
| Curso | Desarrollo de Aplicaciones Empresariales |
| Semestre | Cuarto |
| Periodo | 2026-2 |

## Introducción

TechStore reutiliza el proyecto Lab14-DEA para proteger las operaciones de una tienda en línea. Se conserva el catálogo público y se aplican autenticación JWT, permisos por rol y filtros por propietario. Los importes y el stock se validan en el servidor. El informe de auditoría documenta los controles comprobados y los riesgos que dependen de un despliegue real.

## Objetivos y capacidades

- Configurar autenticación y autorización en Django REST Framework e integrar el flujo JWT en React.
- Verificar el cálculo de importes, la integridad del stock y el aislamiento de pedidos.
- Configurar entornos, revisar dependencias y documentar hallazgos con evidencias reproducibles.
- Ejecutar pruebas unitarias, de integración y de navegador, y preparar la entrega sin publicar archivos privados.

Se utilizaron Python 3.14.3, Django 5.2.17, Django REST Framework 3.18.2, Simple JWT 5.5.1, SQLite 3.50.4, Node.js 24.15.0, React 19.3.1, Axios 1.21.1 y Vite 8.3.6. Las instrucciones de instalación y ejecución están en el [README](README.md).

## Desarrollo de los 12 pasos

### 01. Reutilización de Lab14 e instalación de Simple JWT

**Alumno responsable:** Michael Fernandez Camarena.

**Objetivo:** preparar una copia independiente de TechStore con dependencias y datos de prueba reproducibles.

![Estructura real de Lab15 en Visual Studio Code](evidencias/01-preparacion/01-estructura-editor.jpg)

```text
djangorestframework-simplejwt==5.5.1
PyJWT==2.15.1
```

Se conservó el código y se generó una SQLite independiente con datos sintéticos. Las dependencias quedaron fijadas en `backend/requirements.txt`.

**Prueba.** Se esperaba que las dependencias se instalaran y que Django detectara una configuración válida. Se confirmó Simple JWT 5.5.1, migraciones aplicadas y Django check sin incidencias. [Instalación](evidencias/01-preparacion/02-instalacion-simple-jwt.png)

**Estado:** Completado.

### 02. Autenticación, permisos y vigencia de los tokens

**Alumno responsable:** Michael Fernandez Camarena.

**Objetivo:** configurar autenticación y autorización por defecto en la API, con vigencia explícita.

![Configuración JWT y permisos](evidencias/02-autenticacion-permisos/01-configuracion-jwt-permisos.png)

```python
'DEFAULT_AUTHENTICATION_CLASSES': [
    'rest_framework_simplejwt.authentication.JWTAuthentication',
],
'DEFAULT_PERMISSION_CLASSES': [
    'rest_framework.permissions.IsAuthenticated',
],
'ACCESS_TOKEN_LIFETIME': timedelta(minutes=5),
'REFRESH_TOKEN_LIFETIME': timedelta(days=1),
```

Los dos primeros ajustes pertenecen a `REST_FRAMEWORK` y los dos últimos a `SIMPLE_JWT`. Django Admin conserva su sesión nativa.

**Prueba.** Se esperaban 300 y 86 400 segundos de vigencia y rechazo de tokens inválidos o vencidos. Las vigencias se confirmaron a partir de los JWT verificados y los casos negativos devolvieron 401.

**Estado:** Completado.

### 03. Endpoints de emisión y renovación

**Alumno responsable:** Michael Fernandez Camarena.

**Objetivo:** exponer las vistas de Simple JWT para obtener el par de tokens y renovar el acceso.

![Emisión y renovación con valores ocultos](evidencias/02-autenticacion-permisos/02-emision-renovacion-caducidad.png)

```python
path(
    'token/', never_cache(TokenObtainPairView.as_view(throttle_classes=[TokenObtainThrottle])),
    name='token_obtain_pair',
),
path(
    'token/refresh/', never_cache(TokenRefreshView.as_view(throttle_classes=[TokenRefreshThrottle])),
    name='token_refresh',
),
```

Las rutas actuales preservan el contrato de emisión y renovación e incluyen los límites añadidos durante la auditoría.

**Prueba.** Se esperaba 200 con credenciales o refresh válidos y 401 con credenciales incorrectas o refresh inválido. La API devolvió esos códigos y la renovación emitió un access distinto.

**Estado:** Completado.

### 04. Acceso a pedidos con y sin token

**Alumno responsable:** Michael Fernandez Camarena.

**Objetivo:** comprobar que el listado y la creación exigen autenticación.

![Respuestas para pedidos autenticados y anónimos](evidencias/02-autenticacion-permisos/03-pedidos-y-catalogo-publico.png)

```python
class OrderListCreateView(OwnedOrdersMixin, generics.ListCreateAPIView):
    def get_serializer_class(self):
        if self.request.method == 'POST':
            return OrderCreateSerializer
        return super().get_serializer_class()
```

La vista hereda `IsAuthenticated` y usa un serializador de entrada para la creación.

**Prueba.** Se esperaba 401 sin token, 200 al consultar y 201 al crear con JWT válido. Se obtuvieron 401, 200 y 201. La sesión del administrador sin JWT también devolvió 401 en la API.

**Estado:** Completado.

### 05. Permisos de catálogo, personal y pedidos

**Alumno responsable:** Michael Fernandez Camarena.

**Objetivo:** permitir la lectura pública del catálogo y reservar su escritura para personal autenticado.

![Matriz HTTP de catálogo por rol](evidencias/02-autenticacion-permisos/04-catalogo-permisos-por-rol.png)

```python
class PublicReadStaffWrite(IsAdminUser):
    def has_permission(self, request, view):
        return request.method in SAFE_METHODS or super().has_permission(request, view)
```

Productos y categorías comparten este permiso. Los pedidos siguen bajo el permiso global. El rol proviene de la cuenta guardada en Django.

**Prueba.** Se esperaba 200 para lectura pública, 401 para escritura anónima, 403 para escritura como cliente y 201, 200 o 204 para operaciones válidas de personal. Se verificaron esos códigos.

**Estado:** Completado.

### 06. Tokens centralizados e interceptor Axios

**Alumno responsable:** Michael Fernandez Camarena.

**Objetivo:** mantener los tokens en memoria y adjuntarlos solo a las solicitudes protegidas de la API propia.

![Interceptor y cabecera Bearer con valor oculto](evidencias/03-autenticacion-frontend/05-interceptor-renovacion.png)

```js
config.headers.set('Authorization', `Bearer ${access}`)
config.authGeneration = generation
config.authRevision = revision
```

La asignación ocurre tras validar origen, ruta y necesidad de autenticación. React recibe la identidad y el estado de sesión. El carrito tiene un almacenamiento independiente.

**Prueba.** Se esperaba Bearer en pedidos y ausencia de esa cabecera en el catálogo público y las solicitudes de emisión o refresh. Chromium confirmó esas condiciones y comprobó que la recarga elimina la sesión y conserva el carrito.

**Estado:** Completado.

### 07. Renovación automática y cierre de sesión

**Alumno responsable:** Michael Fernandez Camarena.

**Objetivo:** renovar el acceso con una sola solicitud concurrente y cerrar la sesión cuando falle la renovación.

![Ingreso tras el rechazo de la renovación](evidencias/03-autenticacion-frontend/06-renovacion-rechazada.png)

```js
if (config.authRevision === revision && !await renew(sentGeneration)) throw requestError(error)
if (sentGeneration !== generation || config.signal?.aborted) throw new axios.CanceledError()
return api.request({ ...config, authRetried: true })
```

La generación evita aplicar una renovación a otra sesión. Cada solicitud original se reintenta una vez. Se excluyen los 403 y los fallos de ingreso.

**Prueba.** Se esperaba una renovación compartida para dos consultas vencidas. Se obtuvieron dos 401, un refresh 200 y dos reintentos 200. Con refresh rechazado, se observó un 401 y regreso al formulario, sin ciclos.

**Estado:** Completado.

### 08. Integridad de importes y stock

**Alumno responsable:** Michael Fernandez Camarena.

**Objetivo:** comprobar que solo el servidor determina el total y que una solicitud inválida conserva el inventario.

![Cálculo y persistencia verificados con SQLite](evidencias/04-seguridad-pedidos/02-importes-despues.png)

```python
return sum((item.subtotal for item in self.items.all()), Decimal('0.00'))
```

Cada línea guarda el precio de catálogo al momento de comprar. La verificación de stock y la escritura del pedido se realizan en una transacción.

**Prueba.** Con dos unidades de S/ 23.45 se esperaba S/ 46.90. Al enviar S/ 1.00 y S/ 9 999.99, la API devolvió 201 y las líneas de SQLite dieron S/ 46.90 en ambos casos. Las cantidades inválidas devolvieron 400 y el stock insuficiente, 409, sin cambios parciales.

**Estado:** Completado.

### 09. Propiedad de pedidos y detalle protegido

**Alumno responsable:** Michael Fernandez Camarena.

**Objetivo:** limitar el historial y el detalle a la cuenta autenticada.

![Consultas a pedidos propios, ajenos y anónimos](evidencias/04-seguridad-pedidos/04-propiedad-despues.png)

```python
return Order.objects.filter(user=self.request.user).prefetch_related(
    Prefetch('items', queryset=OrderItem.objects.select_related('product'))
)
```

El filtro se comparte entre listado y detalle. La creación asigna el propietario a partir del usuario autenticado. El detalle es de solo lectura.

**Prueba.** Se esperaban 200 para propio, 404 para ajeno y 401 para anónimo. Los tres códigos se verificaron, incluidos los casos de personal. En Chromium, el cambio de cuenta retiró el historial anterior y conservó el carrito.

**Estado:** Completado.

### 10. Variables de entorno y secretos

**Alumno responsable:** Michael Fernandez Camarena.

**Objetivo:** separar ajustes privados de Django de la configuración pública de React.

![Plantillas de entorno y exclusiones de Git](evidencias/05-auditoria-seguridad/02-vite-y-exclusiones.png)

```python
DEBUG = os.environ.get('DJANGO_DEBUG', '0') == '1'
SECRET_KEY = os.environ.get('DJANGO_SECRET_KEY')
```

Django exige clave y hosts fuera de desarrollo. `VITE_API_BASE_URL` contiene una URL pública. Las claves y contraseñas se guardan en el entorno local y los archivos reales quedan ignorados.

**Prueba.** Se esperaba que las plantillas fueran publicables y que los archivos privados quedaran excluidos. Git confirmó ambos resultados. El escaneo del código publicable y de la compilación no detectó los valores locales ni patrones de JWT o claves privadas.

**Estado:** Completado.

### 11. Auditoría de seguridad y correcciones

**Alumno responsable:** Michael Fernandez Camarena.

**Objetivo:** revisar la configuración, los controles de seguridad y las dependencias, y documentar los riesgos residuales.

![Auditorías de dependencias antes y después](evidencias/05-auditoria-seguridad/06-dependencias.png)

```python
'DEFAULT_THROTTLE_RATES': {
    'jwt_obtain': '20/min',
    'jwt_refresh': '60/min',
},
```

Se usó la matriz complementaria porque la lista oficial de la semana 15 no estaba disponible. Se corrigieron los valores predeterminados de desarrollo, los controles de despliegue, la limitación de JWT y las dependencias con avisos. Se conservaron los hallazgos históricos como pendientes fuera del alcance.

**Prueba.** Se esperaba que los límites devolvieran 429 y que las auditorías reflejaran las actualizaciones. Las pruebas específicas confirmaron 429 y el reanálisis reportó cero avisos en Python y npm. Resultado de los 27 controles: 20 cumplen, 4 corregidos, 2 pendientes y 1 no verificable en localhost. [Informe de auditoría](AUDITORIA-SEGURIDAD.md)

**Estado:** Parcial por falta de la lista oficial del aula. La auditoría complementaria está documentada.

### 12. Publicación en GitHub y entrega en el campus virtual

**Alumno responsable:** Michael Fernandez Camarena.

**Objetivo:** publicar el laboratorio autorizado y entregar el enlace en el campus virtual.

**Captura:** pendiente de publicación y entrega. **Código:** no aplica a este paso.

Al cierre de la Fase 06 se habían completado el inventario y la validación documental. La publicación en GitHub corresponde a la Fase 07. La entrega en el campus virtual es manual y sigue pendiente.

**Prueba.** Se espera comprobar la carpeta publicada y la constancia de entrega cuando corresponda. En la validación final se comprobó que Lab15 sigue local, sin staging, commits nuevos ni push.

**Estado:** Pendiente.

## Matriz de cumplimiento

Estado registrado al cierre de la Fase 06.

| Paso | Implementación o artefacto | Prueba y evidencia | Estado |
| --- | --- | --- | --- |
| 01 | [Dependencias](backend/requirements.txt) | [Preparación e instalación](evidencias/01-preparacion/FASE01.md) | Completado |
| 02 | [Configuración Django](backend/config/settings.py) | [Pruebas de JWT](backend/accounts/tests.py) · [Configuración](evidencias/02-autenticacion-permisos/01-configuracion-jwt-permisos.png) | Completado |
| 03 | [Rutas de la API](backend/config/api_urls.py) | [Pruebas de emisión y refresh](backend/accounts/tests.py) · [Respuestas](evidencias/02-autenticacion-permisos/02-emision-renovacion-caducidad.png) | Completado |
| 04 | [Vista de pedidos](backend/orders/views.py) | [Pruebas de pedidos](backend/orders/tests.py) · [Respuestas](evidencias/02-autenticacion-permisos/03-pedidos-y-catalogo-publico.png) | Completado |
| 05 | [Permisos de catálogo](backend/catalog/views.py) | [Pruebas API](backend/catalog/test_api.py) · [Matriz HTTP](evidencias/02-autenticacion-permisos/04-catalogo-permisos-por-rol.png) | Completado |
| 06 | [Cliente Axios](frontend/src/services/api.js) | [Pruebas de autenticación](frontend/tests/auth.test.mjs) · [Interceptor](evidencias/03-autenticacion-frontend/05-interceptor-renovacion.png) | Completado |
| 07 | [Cliente Axios](frontend/src/services/api.js) | [Chromium JWT](frontend/tests/auth.browser.mjs) · [Regreso al ingreso](evidencias/03-autenticacion-frontend/06-renovacion-rechazada.png) | Completado |
| 08 | [Servicio de pedidos](backend/orders/services.py), [modelos](backend/orders/models.py) | [Pruebas de pedidos](backend/orders/tests.py) · [Importes](evidencias/04-seguridad-pedidos/02-importes-despues.png) | Completado |
| 09 | [Rutas](backend/orders/urls.py) y [vistas de pedidos](backend/orders/views.py) | [Pruebas de pedidos](backend/orders/tests.py) · [Propiedad](evidencias/04-seguridad-pedidos/04-propiedad-despues.png) | Completado |
| 10 | [Entorno Django](backend/.env.example), [entorno Vite](frontend/.env.example) y [exclusiones](.gitignore) | [Pruebas de configuración](backend/config/tests.py) · [Escaneo y plantillas](evidencias/05-auditoria-seguridad/FASE05.md) | Completado |
| 11 | [Informe de auditoría](AUDITORIA-SEGURIDAD.md) | [Controles y límites](evidencias/05-auditoria-seguridad/04-limites-y-controles.png) · [Dependencias](evidencias/05-auditoria-seguridad/06-dependencias.png). Se usó una matriz complementaria. | Parcial |
| 12 | [Inventario preliminar](evidencias/06-validacion-final/FASE06.md) | Validación local. Captura de publicación y constancia de campus pendientes. | Pendiente |

## Resultados de pruebas y auditoría

La validación final aprobó 131 pruebas de Django, 76 unitarias de frontend y 216 casos de navegador e integración. Django check, el control de migraciones y el build quedaron verificados. Lint conservó una advertencia heredada. Python y npm reportaron cero avisos conocidos en la consulta final. La matriz complementaria de seguridad registra 20 controles que cumplen, 4 corregidos, 2 pendientes y 1 no verificable en localhost. [Validación final](evidencias/06-validacion-final/FASE06.md)

## Conclusiones técnicas

1. El cliente Axios concentra el material de autenticación y coordina las renovaciones concurrentes.
2. Los permisos de Django REST Framework protegen las escrituras aunque se invoque la API fuera de React.
3. Los precios históricos, el uso de `Decimal` y la transacción de stock preservan la integridad del pedido.
4. Compartir el filtro por propietario entre listado y detalle mantiene el aislamiento para clientes y personal.
5. Separar la configuración de entorno y auditar el manifiesto permitió corregir dependencias y evitar valores locales en el código publicable.

## Recomendaciones

- Verificar TLS, proxy de confianza y entornos de producción antes de publicar una instancia accesible externamente.
- Evaluar la revocación de JWT y un límite compartido si se usan varios procesos. Revisar los hallazgos históricos con alcance separado.
- Usar el inventario preliminar para revisar el alcance de la futura publicación y recuperar la lista oficial de auditoría si el docente la facilita.
