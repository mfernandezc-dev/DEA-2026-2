# Fase 05 · Configuración y auditoría de seguridad

Se completaron los pasos 10 y 11 con la matriz complementaria. La lista oficial de la semana 15 no estaba disponible entre los archivos accesibles. El informe principal contiene la metodología, las 27 comprobaciones, los hallazgos, las correcciones y los pendientes. [AUDITORIA-SEGURIDAD.md](../../AUDITORIA-SEGURIDAD.md)

Django exige claves y hosts explícitos fuera de desarrollo. Las plantillas de entorno, el lanzador local y las exclusiones de Git separan la configuración privada de la URL pública de React. Se limitaron los endpoints JWT y se actualizaron Django a 5.2.17 y Django REST Framework a 3.18.2. Las auditorías posteriores de Python y npm reportaron cero avisos.

| Evidencia | Contenido |
| --- | --- |
| [01 · Configuración de Django](01-configuracion-django.png) | Entorno, DEBUG, hosts, orígenes, SQLite y cookies |
| [02 · Vite y Git](02-vite-y-exclusiones.png) | Plantillas publicables, URL pública y archivos ignorados |
| [03 · Perfiles de despliegue](03-perfiles-deploy.png) | Comprobaciones de desarrollo y producción representativa |
| [04 · Límites y controles](04-limites-y-controles.png) | Límites JWT y pruebas de configuración, CSRF y CORS |
| [05 · Repositorio e historial](05-repositorio.png) | Escaneo de archivos candidatos, build e historial sin exponer valores |
| [06 · Dependencias](06-dependencias.png) | Auditorías antes y después |
| [07 · Pruebas finales](07-pruebas-finales.png) | Django, frontend, Chromium e instalación limpia |

Cambios limitados a Lab15-DEA, en configuración, plantillas, documentación, dependencias y pruebas. Rama `main`, `HEAD` en `4372f7f`. Sin ramas nuevas, commits ni push. **Fase 05 completada. Fase 06 sin iniciar.**
