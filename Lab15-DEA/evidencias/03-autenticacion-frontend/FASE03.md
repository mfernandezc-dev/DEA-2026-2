# Fase 03 · Autenticación JWT en React e interceptor Axios

**TECSUP · Lab15-DEA · 2 de diciembre de 2026**

## Arquitectura y almacenamiento

La pantalla de ingreso conserva el formulario de TechStore. Valida campos, bloquea envíos simultáneos y distingue credenciales incorrectas de errores de conexión. El cliente Axios envía las credenciales a `POST /api/token/` y utiliza el campo `user` de solo lectura para mostrar la identidad y el rol.

Solo `frontend/src/services/api.js` conserva los tokens de acceso y renovación en variables de módulo. El proveedor de React usa `useSyncExternalStore` para recibir la identidad y el estado de caducidad. El cierre o la recarga completa de una pestaña finaliza su sesión. Una pestaña nueva comienza sin sesión. El cliente elimina la entrada de autenticación heredada al cargar y el navegador conserva únicamente el almacenamiento independiente del carrito y de los favoritos de cine. El cierre manual limpia la identidad y desmonta las vistas privadas. Las respuestas privadas pendientes de una sesión anterior se descartan.

## Interceptores

Los servicios de pedidos, escrituras de catálogo y exámenes señalan las solicitudes que necesitan autenticación. El interceptor valida el origen y la ruta de la API propia y excluye los endpoints de emisión y renovación. El catálogo conserva sus lecturas anónimas. La base pública se configura mediante `VITE_API_BASE_URL`.

```js
config.headers.set('Authorization', `Bearer ${access}`)
config.authGeneration = generation
config.authRevision = revision
```

Ante un 401 de una solicitud que llevaba Bearer, Axios comparte una única renovación en curso. Los 401 de solicitudes que usaron una revisión anterior aprovechan el acceso recién renovado. Cada petición original se reintenta una vez y conserva su método y datos. Las respuestas 403, los errores de conexión de una petición ordinaria y los 401 de ingreso quedan fuera de este flujo.

```js
if (config.authRevision === revision && !await renew(sentGeneration)) throw requestError(error)
if (sentGeneration !== generation || config.signal?.aborted) throw new axios.CanceledError()
return api.request({ ...config, authRetried: true })
```

Si falla la renovación, se limpia la sesión y React redirige a Ingresar. El identificador de sesión impide que una renovación tardía restaure credenciales tras cerrar sesión o cambiar de cuenta. El carrito sigue accesible y conserva sus productos. La cartelera heredada sigue pública y el módulo de exámenes solicita autenticación, según los permisos de la Fase 02.

## Verificación

La suite de JWT se ejecutó con Chromium y Django reales en `localhost:5187` y `127.0.0.1:8016`. Usó SQLite, datos sintéticos y clave de firma aislados. El acceso de prueba duró 7 segundos para provocar caducidad real. En el caso negativo Chromium sustituyó únicamente el cuerpo de la renovación por un valor inválido de prueba y observó el 401 real de Django. La configuración de uso normal mantuvo los cinco minutos de acceso y el día de renovación.

| Caso | Esperado | Obtenido |
| --- | --- | --- |
| Catálogo sin sesión | 200 sin Bearer | 200, cabecera ausente |
| Formulario vacío e ingreso incorrecto | Validación local y 401 sin renovación | Cero peticiones con el formulario vacío, 401 sin refresh al probar credenciales incorrectas |
| Ingreso válido, incluso con doble envío | Una emisión 200 | Una sola petición de emisión, 200 sin Bearer |
| Pedido protegido y compra desde el carrito | Ingreso requerido, creación 201 y listado 200 | Redirección previa, carrito conservado, 201 y 200 con Bearer |
| Acciones administrativas | Cliente sin controles, personal autorizado | Cliente bloqueado y su escritura recibió 403 sin refresh. Personal tuvo acceso al formulario y aprobó la suite CRUD heredada. |
| Dos consultas simultáneas con acceso vencido | 401 en cada consulta, una renovación y un reintento por consulta | Dos 401, un refresh 200 sin Bearer y dos reintentos 200 con Bearer |
| Renovación inválida | 401 y redirección, sin ciclo | Un refresh 401, sesión e historial retirados de la vista y regreso a Ingresar |
| Cierre manual, cambio de cuenta y recarga | Vista anterior limpia, carrito conservado | Historial anterior retirado, carrito conservado antes y después de recargar |
| Almacenamiento del navegador | Ausencia de tokens persistentes | Revisados `localStorage`, `sessionStorage` y cookies visibles para JavaScript |
| Renovación sin conexión, 401 después del reintento y renovaciones tardías | Finalización controlada de la sesión y ausencia de reintentos infinitos | Aprobado con adaptadores de prueba |

| Suite | Aprobadas | Fallidas |
| --- | ---: | ---: |
| Django | 120 | 0 |
| Frontend unitario, incluidas 13 de autenticación | 76 | 0 |
| Navegador heredado | 68 | 0 |
| Exámenes con Django real | 44 | 0 |
| Exámenes con fixture HTTP | 47 | 0 |
| Catálogo HTTP y catálogo en Chromium | 11 + 28 | 0 |
| Carrito en Chromium | 9 | 0 |
| Autenticación JWT en Chromium | 9 | 0 |

`Django check` terminó sin incidencias. Vite compiló 135 módulos. Oxlint terminó con la advertencia heredada de Fast Refresh en `AuthContext.jsx`.

## Archivos y evidencias

- **Autenticación y transporte.** `src/services/api.js`, `src/services/authService.js`, `src/auth/AuthContext.jsx`, `src/auth/session.js` y `src/auth/returnPath.js`.
- **Pantallas y navegación.** `src/App.jsx`, `src/LegacyApp.jsx`, `src/api/exams.js` y las páginas de ingreso, confirmación y pedidos.
- **Pruebas y documentación.** `tests/auth.test.mjs`, `tests/auth.browser.mjs`, suites de catálogo y de exámenes y sus utilidades. Se añadieron comandos en `frontend/package.json` y una configuración aislada en `backend/config/browser_test_settings.py`. [README](../../README.md)

1. [Catálogo público](01-catalogo-publico.png)
2. [Formulario e intento de ingreso incorrecto](02-formulario-login.png)
3. [Sesión autenticada y carrito en confirmación](03-sesion-autenticada.png)
4. [Pedido creado y consultado con JWT](04-pedido-jwt.png)
5. [Interceptor, cabecera oculta y tráfico de renovación](05-interceptor-renovacion.png)
6. [Regreso al ingreso tras un refresh inválido](06-renovacion-rechazada.png)
7. [Resultados de backend, frontend, navegador y compilación](07-resultados-pruebas.png)

## Git y pendientes

La rama `main` y el commit `4372f7f` se conservaron. El estado de Git fuera de Lab15-DEA coincidió antes y después de la fase. Se comprobaron los archivos candidatos a Git contra las credenciales locales y patrones JWT. Las capturas muestran solo los estados HTTP y la presencia de la cabecera, con su valor oculto.

**Fase 03 completada.** Quedan para la Fase 04 la auditoría de totales y de propiedad de pedidos. La auditoría de variables de entorno del backend corresponde a la Fase 05.
