from django.db import transaction
from django.db.models import F
from rest_framework.exceptions import APIException, ValidationError

from catalog.models import Product

from .models import Order, OrderItem


class InsufficientStock(APIException):
    status_code = 409
    default_code = 'insufficient_stock'


@transaction.atomic
def create_order(*, user, items):
    quantities = {item['product_id']: item['quantity'] for item in items}
    for product_id, quantity in sorted(quantities.items()):
        updated = Product.objects.filter(pk=product_id, stock__gte=quantity).update(
            stock=F('stock') - quantity
        )
        if not updated:
            product = Product.objects.filter(pk=product_id).values('name', 'stock').first()
            if product is None:
                raise ValidationError({'items': ['A product no longer exists.']})
            raise InsufficientStock({
                'detail': 'Insufficient stock.',
                'product': product['name'],
                'available_stock': product['stock'],
            })

    products = Product.objects.in_bulk(quantities)
    order = Order.objects.create(user=user)
    OrderItem.objects.bulk_create([
        OrderItem(order=order, product=products[product_id], quantity=quantity,
                  unit_price=products[product_id].price)
        for product_id, quantity in quantities.items()
    ])
    return order
