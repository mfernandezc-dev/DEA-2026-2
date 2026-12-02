# Fase 04 · Seguridad de pedidos, importes y propiedad

**TECSUP · Lab15-DEA · 2 de diciembre de 2026**

## Pasos 8 y 9

El paso 8 verifica que el servidor calcula los importes de los pedidos a partir de precios de catálogo, valida cantidades y mantiene la consistencia del stock. El paso 9 verifica que cada cuenta accede exclusivamente a sus pedidos. Se tomaron dos mediciones por HTTP con SQLite y cuentas sintéticas independientes, una antes de editar el backend y otra después del cambio. Las suites de navegador e integración también usaron bases aisladas.

## Paso 8 · Importes, persistencia y stock

Se consultó en SQLite un precio unitario de **S/ 23.45**. Cada solicitud pidió **2 unidades**, con un total calculado de **S/ 46.90**.

| Caso | Total enviado | Antes | Después | Total comprobado en SQLite |
| --- | ---: | --- | --- | ---: |
| Total inferior | S/ 1.00 | HTTP 201, S/ 46.90 | HTTP 201, S/ 46.90 | S/ 46.90 |
| Total superior | S/ 9 999.99 | HTTP 201, S/ 46.90 | HTTP 201, S/ 46.90 | S/ 46.90 |

También se enviaron un precio unitario de S/ 0.10, un subtotal de S/ 0.20 y campos de descuento. Estos campos quedan fuera del contrato de creación. En ambos casos SQLite guardó dos unidades con el precio unitario histórico de S/ 23.45. El total se deriva de las líneas persistidas mediante `Decimal`. Una actualización posterior del precio de catálogo a S/ 35.00 conservó el precio histórico y el total de S/ 46.90.

El stock pasó de 20 a 16 tras las dos compras válidas. Las cantidades negativa, cero y fraccionaria y el producto inexistente devolvieron 400. El stock insuficiente devolvió 409. Las pruebas comprobaron que esos rechazos conservaron el número de pedidos, las líneas y el stock. Los casos con varios productos incluyeron un artículo válido antes del que provocó el error para verificar la reversión del descuento previo.

Se conservó la implementación de creación. El serializador exige enteros positivos, admite únicamente productos y cantidades para cada línea y toma el usuario de la petición. El servicio aplica el descuento condicional dentro de `transaction.atomic` y copia `products[product_id].price` al campo histórico `unit_price`.

```python
return sum((item.subtotal for item in self.items.all()), Decimal('0.00'))
```

## Paso 9 · Propiedad de los pedidos

Antes del cambio, cada usuario veía exclusivamente sus pedidos en el listado. Ante un campo de propietario suministrado por el cliente, SQLite registró la identidad autenticada. El detalle por ID no existía. Se añadió `GET /api/orders/<id>/` de solo lectura con el mismo filtro que el listado.

```python
return Order.objects.filter(user=self.request.user).prefetch_related(
    Prefetch('items', queryset=OrderItem.objects.select_related('product'))
)
```

| Método y caso | Esperado antes | Obtenido antes | Esperado después | Obtenido después |
| --- | ---: | ---: | ---: | ---: |
| GET listado de A, B o personal | 200, solo propios | 200, solo propios | 200, solo propios | 200, solo propios |
| GET detalle propio de A, B o personal | 404 | 404 | 200 | 200 |
| GET detalle ajeno, incluido personal | 404 | 404 | 404 | 404 |
| GET listado anónimo | 401 | 401 | 401 | 401 |
| POST creación anónima | 401 | 401 | 401 | 401 |
| GET detalle anónimo | 404 | 404 | 401 | 401 |
| POST con otro propietario solicitado | 201, identidad autenticada | 201, guardado para A | 201, identidad autenticada | 201, guardado para A |
| PUT, PATCH y DELETE sobre detalle propio | Ruta ausente | — | 405 | 405 |

La suite autenticada también comprobó que el detalle ajeno tiene la misma respuesta que un ID inexistente. Chromium confirmó que, después del cierre de sesión y el cambio a la cuenta B, la interfaz retiró el historial de A y conservó el carrito.

No se observó aceptación de importes controlados por el cliente ni acceso a datos de otro propietario. La revisión de Lab14 y Lab15 confirmó que el backend anterior solo exponía listado y creación. La cancelación de pedidos nunca estuvo implementada en esas versiones.

## Pruebas

| Suite | Aprobadas | Fallidas |
| --- | ---: | ---: |
| Django, incluidas tres regresiones nuevas de pedidos | 123 | 0 |
| Frontend unitario | 76 | 0 |
| Navegador heredado | 68 | 0 |
| Exámenes con Django real y con fixture HTTP | 44 + 47 | 0 |
| Catálogo por HTTP y en Chromium | 11 + 28 | 0 |
| Carrito en Chromium | 9 | 0 |
| JWT en Chromium, incluido cambio de cuenta | 9 | 0 |

`Django check` terminó sin incidencias. No se detectaron migraciones nuevas ni pendientes. Vite compiló 135 módulos.

## Archivos y evidencias

- `backend/orders/views.py` comparte el filtro por usuario entre listado y detalle. `backend/orders/urls.py` registra el detalle de solo lectura.
- `backend/orders/tests.py` añade regresiones sobre importes derivados, acceso por propietario y permisos del detalle.

1. [Medición inicial de importes y SQLite](01-importes-antes.png)
2. [Medición final de importes, stock y precios históricos](02-importes-despues.png)
3. [Medición inicial de propiedad](03-propiedad-antes.png)
4. [Medición final de propiedad y códigos HTTP](04-propiedad-despues.png)
5. [Código del cálculo, la transacción y el filtro](05-controles-backend.png)
6. [Resultados automatizados y compilación](06-resultados-pruebas.png)

Rama `main`, `HEAD` en `4372f7f`. El estado de Git fuera de Lab15-DEA coincidió con el inicial. Se revisaron los archivos candidatos a Git en busca de credenciales locales y JWT. React y Django quedan disponibles únicamente en localhost.

Se cerraron los servidores de prueba y se eliminaron las bases temporales creadas para la fase. Se restauró el servicio habitual de Lab15 con su SQLite original y se verificó que su SHA-256 se conservó.

**Fase 04 completada.** La auditoría general y la documentación final quedan para las fases 05 y 06.
