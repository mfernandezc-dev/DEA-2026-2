# Auditoría de seguridad de TechStore · Lab15-DEA

**TECSUP · Pasos 10 y 11 · 2 de diciembre de 2026**

## Objetivo y alcance

Se revisaron la configuración, autenticación, autorización, integridad de pedidos, superficie web, dependencias y archivos destinados a Git. La auditoría se limitó al laboratorio local. Las comprobaciones que escriben datos se ejecutaron con cuentas sintéticas y bases aisladas. Para el historial se revisaron rutas y patrones de archivos sin publicar sus valores ni abrir bases antiguas.

**Lista de aula de la semana 15.** No se encontró en los archivos accesibles del repositorio ni se adjuntó con la solicitud. Se usó la matriz complementaria indicada para esta fase. La validación contra el material oficial del docente queda pendiente.

La metodología combinó revisión de código y de configuración, reutilización de evidencias aprobadas, pruebas específicas, regresión completa y consultas a las bases de avisos de PyPI y npm. Una comprobación de configuración de producción se simuló con variables de entorno y dominios reservados. Eso permite verificar los ajustes de Django antes de un despliegue.

## Matriz de comprobaciones

| ID | Recurso y riesgo | Severidad y motivo | Método y evidencia | Inicial | Corrección y posterior | Estado |
| --- | --- | --- | --- | --- | --- | --- |
| A01 | Emisión y renovación JWT | Alta, acceso a cuentas | HTTP y Chromium, [Fases 02](evidencias/02-autenticacion-permisos/FASE02.md) y [03](evidencias/03-autenticacion-frontend/FASE03.md) | Emisión y renovación válidas | Control conservado y regresión repetida | Cumple |
| A02 | Vigencia y tokens rechazados | Alta, reutilización o alteración de credenciales | JWT verificados, casos negativos de [Fase 02](evidencias/02-autenticacion-permisos/02-emision-renovacion-caducidad.png) | 5 min y 1 día, entradas inválidas o vencidas con 401 | Control conservado y suite JWT aprobada | Cumple |
| A03 | Tokens en memoria y datos de sesión | Alta, exposición en almacenamiento o interfaz | [Chromium de Fase 03](evidencias/03-autenticacion-frontend/FASE03.md) y [regresión](evidencias/05-auditoria-seguridad/07-pruebas-finales.png) | Memoria exclusiva, cierre y limpieza de vista | Se comprobó de nuevo el cambio de cuenta y la conservación del carrito | Cumple |
| A04 | Repetición de emisión y renovación | Media, abuso de autenticación si se publica | Revisión de rutas y [pruebas específicas](evidencias/05-auditoria-seguridad/04-limites-y-controles.png) | Vistas sin límites | Emisión 20/min y renovación 60/min por dirección de conexión y proceso. Pruebas de 429, `Retry-After` y límites independientes | Corregido |
| A05 | Revocación de una credencial copiada | Media, el token puede seguir vigente fuera de la interfaz | Revisión del cierre y parámetros de Simple JWT | Cierre local y expiración por tiempo | Se conserva el diseño de la fase 03. La revocación central debe evaluarse para el despliegue | Pendiente |
| Z01 | Permisos globales, catálogo y personal | Alta, escrituras no autorizadas | [Matriz HTTP de Fase 02](evidencias/02-autenticacion-permisos/04-catalogo-permisos-por-rol.png) | Lectura pública y escritura para personal | Control conservado y CRUD repetido | Cumple |
| Z02 | Aislamiento de pedidos | Alta, historial de otras cuentas | [Fase 04 postcambio](evidencias/04-seguridad-pedidos/04-propiedad-despues.png) | Propio 200, ajeno 404, anónimo 401 | Control conservado y pruebas de pedidos aprobadas | Cumple |
| Z03 | Suplantación de propietario o rol | Alta, escalamiento de privilegios | [Fase 02](evidencias/02-autenticacion-permisos/FASE02.md) y [Fase 04](evidencias/04-seguridad-pedidos/FASE04.md) | Roles de la base y propietario de la identidad JWT | Controles conservados y regresiones aprobadas | Cumple |
| I01 | Totales, precios, descuentos y valores derivados | Alta, integridad monetaria | [HTTP y SQLite de Fase 04](evidencias/04-seguridad-pedidos/02-importes-despues.png) | Importe calculado desde los precios de catálogo | Control conservado y suite de importes aprobada | Cumple |
| I02 | Cantidades, inventario y transacciones | Alta, órdenes parciales o sobreventa | [Fase 04](evidencias/04-seguridad-pedidos/FASE04.md) y regresiones Django | Enteros positivos, actualización condicional y reversión | Controles conservados y pruebas de atomicidad aprobadas | Cumple |
| I03 | Validación de entradas y errores por campo | Media, datos inválidos o regresión de clientes | Serializadores y suites de exámenes, catálogo y pedidos | Validaciones explícitas y restricciones de base | Se conservó el contrato de errores de opciones al actualizar DRF. Pasaron las comprobaciones heredadas | Cumple |
| S01 | XSS en contenido mostrado por React | Alta si llegara a ejecutarse contenido activo | Revisión de JSX y prueba en catálogo con una descripción literal con ángulos y ampersand | React interpolaba los campos como texto | Chromium mostró la descripción exacta y cero elementos HTML derivados. Sin sinks de HTML crudo en el código de aplicación revisado | Cumple |
| S02 | Inyección SQL | Alta, integridad y confidencialidad de la base | Búsqueda de consultas crudas y revisión de filtros, [documentación de pedidos](evidencias/04-seguridad-pedidos/FASE04.md) | Operaciones con ORM y validación de parámetros | Se conservó el ORM. Sin uso de consultas crudas en los módulos revisados | Cumple |
| S03 | CSRF en Django Admin y API | Alta, acciones usando una sesión del navegador | Middleware, autenticación JWT y [test con verificación CSRF](evidencias/05-auditoria-seguridad/04-limites-y-controles.png) | Admin aplicaba middleware y API usaba Bearer | Admin devolvió 403 sin CSRF. Cookie CSRF con `HttpOnly` y modo seguro bajo HTTPS | Cumple |
| S04 | CORS de orígenes no autorizados | Media, exposición cruzada a otros sitios | [Preflight de orígenes permitido y ajeno](evidencias/05-auditoria-seguridad/04-limites-y-controles.png) | Lista explícita de localhost | Se conservaron los orígenes locales. El origen ajeno quedó sin cabecera de permiso; producción tiene lista vacía por defecto | Cumple |
| S05 | DEBUG, claves y hosts | Media local, alta si un entorno publicado hereda DEBUG | Revisión inicial y [checks de perfiles](evidencias/05-auditoria-seguridad/03-perfiles-deploy.png) | DEBUG activo si faltaba la variable | Desarrollo explícito. El perfil predeterminado exige clave y hosts. Los hosts desconocidos obtienen 400 | Corregido |
| S06 | Trazas o detalles en errores | Media, divulgación de información interna | [Prueba de 404 con DEBUG desactivado](evidencias/05-auditoria-seguridad/04-limites-y-controles.png) y revisión de Axios | Información de depuración disponible en modo local | 404 de producción sin traza ni listado de rutas. Axios conserva el manejo de errores con información filtrada | Cumple |
| S07 | Carga de imágenes | Media, almacenamiento de contenido no válido | `ImageField` de Django, Pillow y suite de catálogo | Imagen ausente o inválida rechazada | Confirmado por pruebas de backend y Chromium | Cumple |
| S08 | Contraseñas y credenciales | Alta, acceso no autorizado | Settings, comando de usuarios sintéticos y pruebas de emisión | Validadores Django y contraseñas con hash | Claves y contraseñas leídas del entorno local y plantillas con valores secretos vacíos | Cumple |
| S09 | HTTPS, HSTS y cookies para producción | Alta, exposición de sesión o tráfico | [Django check --deploy](evidencias/05-auditoria-seguridad/03-perfiles-deploy.png) | Perfil no diferenciaba todos los ajustes seguros | Perfil sin DEBUG redirige a HTTPS, activa HSTS y protege cookies de sesión y CSRF | Corregido |
| S10 | HTTPS real, proxy y varios procesos | Alta, controles dependen de infraestructura | Alcance local y prueba representativa de settings | Sin despliegue real | TLS, proxy, límites compartidos y políticas de subdominio solo verificables en el destino | No verificable |
| D01 | Dependencias Python de ejecución | Alta, avisos en paquetes del servidor | [pip-audit antes y después](evidencias/05-auditoria-seguridad/06-dependencias.png) | 14 entradas de aviso, 10 IDs distintos en dos paquetes | Django 5.2.17 y DRF 3.18.2. Cero avisos posteriores en las nueve dependencias declaradas | Corregido |
| D02 | Dependencias JS de producción y desarrollo | Media, ejecución y cadena de suministro | [npm audit completo y de producción](evidencias/05-auditoria-seguridad/06-dependencias.png) | Cero avisos | Cero en la auditoría completa y en `--omit=dev`. Versiones conservadas | Cumple |
| R01 | Exclusiones de entorno y archivos privados | Alta, filtración por Git | [Plantillas y git check-ignore](evidencias/05-auditoria-seguridad/02-vite-y-exclusiones.png) | Entornos principales ignorados | Se ampliaron patrones para SQLite, almacenes de claves y archivos de entorno. Plantillas publicables | Cumple |
| R02 | Secretos en candidatos a Git y build | Alta, publicación de credenciales | [Escaneo local y de dist](evidencias/05-auditoria-seguridad/05-repositorio.png) | Vite exponía una URL pública | El escaneo no detectó valores locales, JWT ni patrones de clave privada en el alcance revisado | Cumple |
| R03 | Secretos y bases heredadas fuera de Lab15 | Media, persistencia de claves en historial | [18 commits y 333 objetos de texto candidatos](evidencias/05-auditoria-seguridad/05-repositorio.png) | Tres rutas con claves Django literales y una ruta SQLite antigua | Se registraron las rutas sin valores. Remediación fuera del alcance y sin reescritura de historial | Pendiente |
| R04 | Instalación nueva y configuración local | Media, deriva de entorno | [Instalación limpia y compilación](evidencias/05-auditoria-seguridad/07-pruebas-finales.png) | Lanzamiento dependía de variables preparadas en fases previas | Plantillas copiadas, instalación limpia de Python y npm, migración, cuentas sintéticas y build verificados | Cumple |

**Resultado de las 27 comprobaciones.** 20 cumplen, 4 corregidas, 2 pendientes y 1 no verificable.

## Hallazgos y dependencias

- **Alta.** Los avisos de Python afectaban a Django y DRF. La severidad se refiere a los avisos publicados y al riesgo de los paquetes del servidor. La revisión local no reprodujo vulnerabilidades. Se actualizaron únicamente esos paquetes y se verificó la compatibilidad. [Django 5.2.17](https://www.djangoproject.com/weblog/2026/aug/04/security-releases/) · [DRF 3.18.2](https://github.com/encode/django-rest-framework/releases/tag/3.18.2)
- **Media.** Configuración activa de desarrollo por defecto y autenticación JWT sin límites. Se corrigieron ambos controles. El límite se basa en la conexión directa y el caché del proceso. DRF documenta que el límite en caché puede admitir solicitudes adicionales bajo concurrencia y que funciona como control básico, no como mitigación de denegación de servicio. [Throttling de DRF](https://www.django-rest-framework.org/api-guide/throttling/)
- **Media, residual.** El historial contiene claves Django literales en `Lab06-DEA/config/settings.py`, `Lab08-DEA/config/settings.py` y `Lab12-DEA/backend/config/settings.py`, y una ruta de base histórica `Lab05-DEA/db.sqlite3`. Si las claves se reutilizan, deben rotarse. La revisión de la base histórica, si se autoriza, requiere un alcance separado.
- **Baja.** Oxlint mantiene la advertencia anterior de Fast Refresh. No afecta el control de sesión demostrado por las pruebas.

`pip-audit` consultó PyPI sobre los nueve paquetes fijados en el manifiesto y `pip check` confirmó el entorno instalado. Antes hubo 14 entradas, incluidas repeticiones de cuatro IDs, y después cero. La auditoría de npm devolvió cero en el árbol completo, que incluye desarrollo, y cero en producción. Los resultados reflejan los avisos publicados en el momento de la consulta. [pip-audit](https://github.com/pypa/pip-audit)

## Desarrollo y producción

| Control | Desarrollo local | Producción representativa |
| --- | --- | --- |
| Entorno y hosts | `DJANGO_DEBUG=1` explícito, hosts de loopback, `backend/.env` ignorado | DEBUG desactivado, clave de Django y hosts explícitos |
| Orígenes | Lista de React local, CSRF según Django Admin | CORS y CSRF por listas de orígenes completos, vacías si no se configuran |
| HTTPS y cookies | HTTP en loopback. Cinco advertencias esperadas de `check --deploy` | Redirección y cookies seguras. Dos avisos opcionales de HSTS por defecto; cero con las dos opciones habilitadas en la prueba representativa |
| Base de datos y firma | SQLite local, ruta y claves desde el entorno | Ruta elegida por el entorno y clave de firma independiente recomendada |

Antes de publicar, se recomienda verificar TLS real, proxy de confianza y cobertura de subdominios antes de adoptar precarga HSTS. Para varios procesos, revisar un límite compartido de autenticación, protección del acceso a Django Admin y política de revocación. Estos controles de infraestructura quedaron fuera del entorno local. [Lista de despliegue de Django](https://docs.djangoproject.com/en/5.2/howto/deployment/checklist/)

## Pruebas y conclusión

131 pruebas de Django, 76 unitarias de frontend y 216 casos de navegador e integración aprobaron en las ejecuciones finales. La revisión específica de configuración y autenticación ejecutó 20 pruebas. En una ejecución agrupada, la suite de catálogo alcanzó el límite JWT tras las suites anteriores. El backend devolvió 429 y la suite aprobó al ejecutarse por separado, con el mismo límite. Pasaron Django check, la comprobación de migraciones, la compilación y lint con una advertencia heredada.

El backend exige configuración explícita fuera de desarrollo y limita la emisión y renovación JWT. La revisión del frontend verificó que los tokens permanecen en memoria y que los importes y la propiedad de los pedidos siguen protegidos. Las pruebas se ejecutaron con bases separadas y los servicios de trabajo quedan en localhost.

En la validación final, los grupos de integración usaron procesos Django separados. La suite de catálogo aprobó sin respuestas 429 y los límites JWT se conservaron. Las cifras de pruebas, los 27 controles y las auditorías de dependencias mantuvieron sus resultados. [Validación final](evidencias/06-validacion-final/FASE06.md)

### Evidencias

- [Fase 01 · Preparación](evidencias/01-preparacion/FASE01.md)
- [Fase 02 · Backend JWT](evidencias/02-autenticacion-permisos/FASE02.md)
- [Fase 03 · Autenticación React](evidencias/03-autenticacion-frontend/FASE03.md)
- [Fase 04 · Pedidos](evidencias/04-seguridad-pedidos/FASE04.md)
- [Fase 05 · Resumen y capturas](evidencias/05-auditoria-seguridad/FASE05.md)
