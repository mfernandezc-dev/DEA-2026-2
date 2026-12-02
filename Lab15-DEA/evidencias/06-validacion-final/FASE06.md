# Fase 06 · Validación final e inventario de publicación

**Lab15-DEA · TECSUP · 2 de diciembre de 2026**

## Resultados finales

| Comprobación | Resultado |
| --- | --- |
| Django check y migraciones | Sin incidencias, migraciones pendientes ni cambios de modelos por generar |
| Django | 131 aprobadas, 0 fallidas. Incluye pruebas específicas de límites JWT, permisos, importes y stock |
| Frontend unitario | 76 aprobadas, 0 fallidas |
| Navegador heredado | 68 aprobadas |
| Exámenes con Django real y fixture HTTP | 44 y 47 aprobadas |
| Catálogo por HTTP y en Chromium | 11 y 28 aprobadas |
| Carrito y JWT en Chromium | 9 y 9 aprobadas |
| Total de navegador e integración | 216 aprobadas, 0 fallidas |
| React | Build correcto, 135 módulos transformados |
| Lint | Correcto con una advertencia heredada de Fast Refresh |
| Dependencias | `pip-audit` reportó 0 avisos en 9 dependencias. `npm audit` reportó 0 en el árbol completo y en producción |

Se comprobaron con HTTP y Chromium el catálogo público, el ingreso JWT, la compra, el historial propio, los permisos de personal, la renovación y el cierre de sesión. La revalidación aislada de pedidos confirmó S/ 46.90 calculados desde SQLite, respuesta 404 para pedidos ajenos y 401 para el detalle anónimo.

El proceso Django de las suites de exámenes y el de las suites de catálogo usaron cachés independientes. Se conservó la misma SQLite sintética entre ambos y se reinició solo el proceso de pruebas, con los límites JWT originales. JWT en Chromium usó otra SQLite, clave propia y acceso de siete segundos. Las pruebas que escriben datos quedaron fuera de la base de trabajo. El servicio final regresó a la SQLite original. [Documentación y comprobaciones de publicación](01-documentacion-y-publicacion.png)

## Cumplimiento de los 12 pasos

| Paso | Validación | Estado |
| --- | --- | --- |
| 01 | Reutilización de Lab14 e instalación de Simple JWT | Completado |
| 02 | Configuración JWT, permisos y vigencias | Completado |
| 03 | Emisión y renovación de tokens | Completado |
| 04 | Pedidos con JWT y rechazo sin token | Completado |
| 05 | Catálogo público y escritura de personal | Completado |
| 06 | Tokens en memoria e interceptor Axios | Completado |
| 07 | Renovación compartida y cierre ante fallo | Completado |
| 08 | Importes derivados en el servidor | Completado |
| 09 | Pedidos aislados por propietario | Completado |
| 10 | Variables de entorno y build sin secretos detectados | Completado |
| 11 | Auditoría complementaria realizada. La lista oficial de aula no estaba disponible | Parcial |
| 12 | Publicación en GitHub y entrega manual en el campus virtual | Pendiente |

Son 10 pasos completados, uno parcial y uno pendiente. La matriz académica vincula cada paso con implementación, pruebas y evidencias. [Entregable académico](../../ENTREGABLE-LAB15.md)

## Verificación documental

Se verificaron las rutas relativas y la existencia de los archivos enlazados en los Markdown del laboratorio. Se reparó un enlace de la Fase 01 que apuntaba a la vista de inicio de sesión retirada en la Fase 02. El README incluye 10 capturas previas y dos diagramas Mermaid. El entregable incluye los 12 pasos y la captura real de la estructura en VS Code. Se conservaron las 31 capturas previas y se añadió una evidencia de validación documental.

Se contrastaron cifras y estados con los nuevos resultados y se revisó la redacción en español con un diccionario local y revisión contextual. Se ejecutó en una carpeta aislada el bloque del README que genera los valores privados. Se comprobó que crea varios valores distintos y conserva el archivo al repetirlo. En el material publicable se buscaron valores de credenciales locales, patrones de JWT y claves privadas. El escaneo no detectó coincidencias. Las capturas referenciadas corresponden al laboratorio y los identificadores visibles de prueba son sintéticos. El nombre del alumno se incluye en el entregable académico.

## Inventario preliminar

Los candidatos se obtuvieron con `git ls-files --cached --others --exclude-standard` limitado a `Lab15-DEA`. El inventario preliminar de la Fase 06 fue de 220 archivos y 2 217 818 bytes. La tabla registra los tamaños locales tras los ajustes editoriales de la Fase 07.

| Grupo | Archivos | Bytes |
| --- | ---: | ---: |
| Raíz | 4 | 43004 |
| Backend | 68 | 242365 |
| Frontend | 110 | 445636 |
| Evidencias | 38 | 1486831 |
| Total publicable | 220 | 2217836 |

Se conservan fuentes, migraciones, pruebas, manifiestos, lockfile, scripts de ejecución, plantillas `.env.example`, documentación y capturas revisadas.

| Exclusión | Motivo |
| --- | --- |
| `.env`, `.env.local` y archivos de claves o credenciales | Contienen o pueden contener configuración privada |
| `.venv/`, `node_modules/` y cachés | Son dependencias instaladas o artefactos reproducibles |
| SQLite local y medios generados | Son datos de ejecución local |
| `dist/`, `.runtime/`, temporales y logs | Se generan durante la ejecución y pueden contener información local |

## Pendientes

La publicación en GitHub queda pendiente de la Fase 07. La entrega en el campus virtual es manual y sigue pendiente. Quedan fuera de esta entrega la lista oficial del aula, la remediación de hallazgos históricos en otros laboratorios y la validación de TLS, proxy, revocación JWT y límites compartidos en un despliegue real. [Informe de auditoría](../../AUDITORIA-SEGURIDAD.md)

Rama `main`, `HEAD` en `4372f7f`. El estado fuera de Lab15-DEA coincidió con el inicial. Sin staging nuevo, ramas nuevas, commits ni push. Django y React permanecen en localhost.
