# Fase 01 · Preparación de Lab15-DEA

**TECSUP · Desarrollo de Aplicaciones Empresariales · 2 de diciembre de 2026**

## Proyecto y entorno

Se copiaron 172 archivos de proyecto de Lab14-DEA, incluidos el backend, el frontend, los modelos, las migraciones, las pruebas y las imágenes sintéticas del catálogo. Se excluyeron las evidencias anteriores, el entorno virtual, las dependencias instaladas, las cachés, las compilaciones, los archivos locales de entorno, los secretos y la base de datos de origen.

| Componente | Versión comprobada |
| --- | --- |
| Python / pip | 3.14.3 / 25.3 |
| Node.js / npm | 24.15.0 / 11.12.1 |
| Django / Django REST Framework | 5.2.15 / 3.16.1 |
| React / Vite | 19.3.1 / 8.3.6 |
| Simple JWT / PyJWT | 5.5.1 / 2.15.1 |

Se fijaron Simple JWT y su dependencia PyJWT en `backend/requirements.txt`. Las dependencias heredadas conservaron sus versiones. Se comprobó la instalación mediante importación y `pip check`. La aplicación sigue usando la autenticación heredada de Django REST Framework. [Simple JWT en PyPI](https://pypi.org/project/djangorestframework-simplejwt/5.5.1/)

SQLite se creó desde cero en `backend/db.sqlite3`. Los comandos heredados `seed_catalog` y `seed_demo` cargaron tres categorías, ocho productos con imágenes locales, dos exámenes y doce preguntas. Se repitieron ambos comandos y se verificaron los conteos. Quedó un pedido sintético en SQLite. La cuenta compradora se desactivó y la base quedó con cero tokens. Git ignora la base, la carpeta de imágenes generadas, el entorno virtual, `node_modules`, `dist`, `.runtime` y los archivos locales de entorno.

## Pruebas y compilación

| Verificación | Resultado |
| --- | --- |
| `manage.py migrate`, `check` y `makemigrations --check --dry-run` | 25 migraciones aplicadas, cero incidencias y cero cambios de modelo pendientes |
| `manage.py test` | 113 aprobadas |
| `node --test`, siete archivos | 69 aprobadas |
| `npm test`, navegador heredado | 68 aprobadas |
| `test:integration` / `test:integration:fixture` | 44 con Django y 47 con datos simulados, con limpieza confirmada |
| `test:catalog:integration` / `test:catalog:browser` | 11 por HTTP y 28 en navegador, con limpieza confirmada |
| `node tests/cart.browser.mjs --capture` | 9 aprobadas, incluida persistencia al recargar |
| `npm run build` | Compilación correcta, 135 módulos transformados |
| `npm run lint` | Una advertencia heredada de Fast Refresh en `src/auth/AuthContext.jsx` |

En el recorrido de compra real se visualizaron los ocho productos, se añadió un artículo al carrito, se inició sesión y se confirmó el pedido. El pedido apareció en «Mis pedidos» y la API confirmó la reducción de stock en una unidad.

La prueba heredada de cancelación de `ExamList` falló inicialmente porque el navegador no identificaba la petición pendiente. En Lab15 se habilitó el seguimiento de la pila asíncrona y se mantuvo pendiente la respuesta real hasta desmontar el componente. Se conservó la comprobación de que la petición se canceló y de que la siguiente terminó correctamente.

## Servicios y archivos relevantes

- **React** en [http://localhost:5185/](http://localhost:5185/), con escucha en `::1:5185`. El cliente usa claves propias en el almacenamiento del navegador.
- **Django** en [http://127.0.0.1:8015/api/](http://127.0.0.1:8015/api/), con escucha en `127.0.0.1:8015`.
- [Configuración, CORS y autenticación](../../backend/config/settings.py), [rutas de API](../../backend/config/api_urls.py), [migración del inicio de sesión en la Fase 02](../02-autenticacion-permisos/FASE02.md) y [servicio de pedidos](../../backend/orders/services.py).
- [Dependencias de Python](../../backend/requirements.txt), [manifiesto de React](../../frontend/package.json), [lockfile](../../frontend/package-lock.json), [configuración de Vite](../../frontend/vite.config.js) y [cliente HTTP](../../frontend/src/services/api.js).
- [Carga del catálogo](../../backend/catalog/management/commands/seed_catalog.py), [carga de exámenes](../../backend/quiz/management/commands/seed_demo.py) y [pasos para reproducir el entorno](../../README.md).

## Evidencias

1. [Estructura de Lab15-DEA y manifiesto en Visual Studio Code](01-estructura-editor.jpg).
2. [Salida real de la instalación y listado de versiones de pip](02-instalacion-simple-jwt.png).
3. [Resultados de migraciones, pruebas y compilación](03-resultados-pruebas.png).
4. [Catálogo con datos locales](04-catalogo.png).
5. [Carrito con cantidades persistidas después de recargar](05-carrito.png).
6. [Pedido creado desde la interfaz con una cuenta sintética](06-pedido.png).

## Git y estado de la fase

Se trabajó en la rama `main`, con `HEAD` en `4372f7f` y el remoto `origin` en `https://github.com/mfernandezc-dev/DEA-2026-2.git`. El estado de Git fuera de Lab15-DEA coincidió antes y después. Conservó los 495 archivos sin seguimiento que ya existían en Lab11-DEA y Lab12-DEA, con el mismo hash SHA-256 del estado. La única carpeta nueva es Lab15-DEA. No se crearon ramas ni commits y no se ejecutó push.

**Fase 01 completada.** La instalación de Simple JWT quedó lista para las fases siguientes.
