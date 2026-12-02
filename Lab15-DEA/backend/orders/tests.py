from decimal import Decimal
from unittest.mock import patch

from django.contrib import admin
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.db.models.deletion import ProtectedError
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.tokens import AccessToken

from catalog.models import Category, Product

from .models import Order, OrderItem


class OrderTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.buyer = get_user_model().objects.create_user(username='test-buyer')
        cls.staff = get_user_model().objects.create_superuser(username='test-staff')
        category = Category.objects.create(name='Test category')
        cls.product = Product.objects.create(
            category=category, name='Test product', description='Test description',
            price=Decimal('12.30'), stock=10, image='catalog/test.png',
        )
        cls.order = Order.objects.create(user=cls.buyer)
        cls.item = OrderItem.objects.create(
            order=cls.order, product=cls.product, quantity=3, unit_price=Decimal('9.90'),
        )

    def test_defaults_and_historical_total(self):
        self.assertEqual(self.order.status, Order.Status.PENDING)
        self.assertIsNotNone(self.order.created_at)
        self.assertEqual(self.order.user, self.buyer)
        self.assertEqual(self.item.subtotal, Decimal('29.70'))
        self.assertEqual(self.order.total, Decimal('29.70'))
        Product.objects.filter(pk=self.product.pk).update(price=Decimal('15.50'))
        self.assertEqual(self.order.total, Decimal('29.70'))
        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 10)

    def test_empty_order_total(self):
        self.assertEqual(Order(user=self.buyer).total, Decimal('0.00'))
        self.assertEqual(Order.objects.create(user=self.buyer).total, Decimal('0.00'))

    def test_quantity_and_price_constraints(self):
        for field, value in (
            ('quantity', 0), ('quantity', -1), ('unit_price', Decimal('-0.01')),
        ):
            with self.subTest(field=field, value=value):
                with self.assertRaises(IntegrityError), transaction.atomic():
                    OrderItem.objects.filter(pk=self.item.pk).update(**{field: value})
        OrderItem.objects.filter(pk=self.item.pk).update(unit_price=Decimal('0.00'))
        self.assertEqual(self.order.total, Decimal('0.00'))

    def test_status_constraint(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            Order.objects.filter(pk=self.order.pk).update(status='invalid')

    def test_product_is_unique_per_order(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            OrderItem.objects.create(
                order=self.order, product=self.product,
                quantity=1, unit_price=Decimal('1.00'),
            )
        another_order = Order.objects.create(user=self.buyer)
        OrderItem.objects.create(
            order=another_order, product=self.product,
            quantity=1, unit_price=Decimal('1.00'),
        )
        self.assertEqual(another_order.items.count(), 1)

    def test_references_and_order_cascade(self):
        with self.assertRaises(ProtectedError):
            self.product.delete()
        with self.assertRaises(ProtectedError):
            self.buyer.delete()
        self.order.delete()
        self.assertFalse(OrderItem.objects.filter(pk=self.item.pk).exists())
        self.assertTrue(Product.objects.filter(pk=self.product.pk).exists())

    def test_catalog_reports_protected_product(self):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.staff)}')
        response = client.delete(reverse('product-detail', args=[self.product.pk]))
        self.assertEqual(response.status_code, 409)

    def test_admin_registration_and_order_inline(self):
        self.assertTrue(admin.site.is_registered(Order))
        self.assertTrue(admin.site.is_registered(OrderItem))
        self.client.force_login(self.staff)
        response = self.client.get(reverse('admin:orders_order_change', args=[self.order.pk]))
        self.assertContains(response, 'Test product')
        self.assertContains(response, '9.90')
        self.assertContains(response, '29.70')
        inline = response.context['inline_admin_formsets'][0]
        self.assertEqual(inline.formset.initial_form_count(), 1)
        self.assertFalse(inline.has_add_permission)
        self.assertFalse(inline.has_change_permission)
        self.assertFalse(inline.has_delete_permission)
        self.assertEqual(self.client.get(reverse('admin:orders_order_add')).status_code, 200)
        self.assertContains(self.client.get(reverse('admin:orders_orderitem_changelist')), 'Test product')


class OrdersAPITests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        cls.buyer = users.create_user(username='api-buyer')
        cls.other = users.create_user(username='api-other')
        cls.staff = users.create_user(username='api-staff', is_staff=True)
        cls.token = AccessToken.for_user(cls.buyer)
        cls.other_token = AccessToken.for_user(cls.other)
        category = Category.objects.create(name='Order test category')
        cls.first = Product.objects.create(
            name='First', description='Test', category=category, stock=8, price=Decimal('12.90'),
            image='catalog/test.png',
        )
        cls.second = Product.objects.create(
            name='Second', description='Test', category=category, stock=6, price=Decimal('0.20'),
            image='catalog/test.png',
        )

    def setUp(self):
        self.url = reverse('orders:list-create')
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.token}')

    def post(self, items, **extra):
        return self.client.post(self.url, {'items': items, **extra}, format='json')

    def item(self, product, quantity, **extra):
        return {'product_id': product.pk, 'quantity': quantity, **extra}

    def assert_inventory(self, first, second):
        self.first.refresh_from_db()
        self.second.refresh_from_db()
        self.assertEqual((self.first.stock, self.second.stock), (first, second))

    def test_create_uses_server_identity_status_and_prices_and_decrements_stock(self):
        response = self.post(
            [self.item(self.first, 2, unit_price='0.01'), self.item(self.second, 3)],
            user=self.other.pk, status='completed', total='0.01',
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data['status'], 'pending')
        self.assertEqual(response.data['total'], '26.40')
        self.assertEqual(
            [(line['quantity'], line['unit_price'], line['subtotal']) for line in response.data['items']],
            [(2, '12.90', '25.80'), (3, '0.20', '0.60')],
        )
        order = Order.objects.get(pk=response.data['id'])
        self.assertEqual(order.user, self.buyer)
        self.assert_inventory(6, 3)

    def test_history_only_lists_owner_and_keeps_historical_prices(self):
        self.assertEqual(self.post([self.item(self.first, 2)]).status_code, 201)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.other_token}')
        self.assertEqual(self.client.get(self.url).data['count'], 0)
        self.assertEqual(self.post([self.item(self.second, 3)]).status_code, 201)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.token}')
        Product.objects.filter(pk=self.first.pk).update(price=Decimal('24.99'))
        history = self.client.get(self.url).data
        self.assertEqual(history['count'], 1)
        self.assertEqual(history['results'][0]['items'][0]['unit_price'], '12.90')
        self.assertEqual(history['results'][0]['total'], '25.80')

    def test_monetary_fields_from_clients_do_not_change_stored_lines_or_total(self):
        for submitted_total in ('0.01', '9999.99'):
            with self.subTest(submitted_total=submitted_total):
                response = self.post(
                    [self.item(self.first, 2, unit_price='0.01', subtotal='0.02', discount='10.00')],
                    total=submitted_total, subtotal='0.02', discount='10.00',
                )
                self.assertEqual(response.status_code, 201)
                self.assertEqual(response.data['total'], '25.80')
                order = Order.objects.get(pk=response.data['id'])
                line = order.items.get()
                self.assertEqual((line.unit_price, line.quantity), (Decimal('12.90'), 2))
                self.assertEqual(order.total, Decimal('25.80'))
        self.assertEqual(OrderItem.objects.count(), 2)
        self.assert_inventory(4, 6)

    def test_detail_is_filtered_by_owner_even_for_staff(self):
        first = self.post([self.item(self.first, 1)])
        self.assertEqual(first.status_code, 201)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.other_token}')
        second = self.post([self.item(self.second, 1)])
        self.assertEqual(second.status_code, 201)
        first_url = reverse('orders:detail', args=[first.data['id']])
        second_url = reverse('orders:detail', args=[second.data['id']])
        self.assertEqual(self.client.get(second_url).data, second.data)
        self.assertEqual(self.client.get(first_url).status_code, 404)

        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.token}')
        self.assertEqual(self.client.get(first_url).data, first.data)
        foreign = self.client.get(second_url)
        missing = self.client.get(reverse('orders:detail', args=[99999]))
        self.assertEqual(foreign.status_code, 404)
        self.assertEqual(foreign.data, missing.data)

        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.staff)}')
        self.assertEqual(self.client.get(first_url).status_code, 404)
        self.assertEqual(self.client.get(second_url).status_code, 404)
        self.assertEqual(self.client.get(self.url).data['count'], 0)

    def test_detail_is_read_only_and_requires_jwt(self):
        created = self.post([self.item(self.first, 1)])
        url = reverse('orders:detail', args=[created.data['id']])
        self.assertEqual(self.client.get(url).status_code, 200)
        self.assertEqual(self.client.head(url).status_code, 200)
        for method in ('put', 'patch', 'delete'):
            with self.subTest(method=method):
                self.assertEqual(getattr(self.client, method)(url).status_code, 405)
        self.client.credentials()
        for method in ('get', 'head', 'options', 'put', 'patch', 'delete'):
            with self.subTest(method=method):
                self.assertEqual(getattr(self.client, method)(url).status_code, 401)
        self.assertEqual(Order.objects.count(), 1)
        self.assert_inventory(7, 6)

    def test_orders_require_a_token_even_with_an_admin_session(self):
        self.client.credentials()
        self.client.force_login(self.buyer)
        for method in ('get', 'head', 'options', 'put', 'patch', 'delete'):
            with self.subTest(method=method):
                self.assertEqual(getattr(self.client, method)(self.url).status_code, 401)
        self.assertEqual(self.post([self.item(self.first, 2)]).status_code, 401)
        self.assert_inventory(8, 6)

    def test_invalid_and_duplicate_quantities_reject_the_entire_request(self):
        payloads = [[]]
        payloads.extend([self.item(self.first, bad)] for bad in [0, -1, 1.5, 2.0, True, '2', 2147483648])
        payloads.append([self.item(self.first, 1), self.item(self.first, 2)])
        for items in payloads:
            with self.subTest(items=items):
                self.assertEqual(self.post(items).status_code, 400)
        self.assertFalse(Order.objects.exists())
        self.assert_inventory(8, 6)

    def test_missing_product_rolls_back_previous_decrement(self):
        response = self.post([self.item(self.first, 2), {'product_id': 99999, 'quantity': 1}])
        self.assertEqual(response.status_code, 400)
        self.assertIn('items', response.data)
        self.assertFalse(Order.objects.exists())
        self.assertFalse(OrderItem.objects.exists())
        self.assert_inventory(8, 6)

    def test_insufficient_stock_rolls_back_previous_decrement(self):
        response = self.post([self.item(self.first, 2), self.item(self.second, 7)])
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.data['product'], self.second.name)
        self.assertFalse(Order.objects.exists())
        self.assertFalse(OrderItem.objects.exists())
        self.assert_inventory(8, 6)

    def test_only_the_first_sequential_order_gets_the_last_unit(self):
        Product.objects.filter(pk=self.first.pk).update(stock=1)
        payload = [self.item(self.first, 1)]
        self.assertEqual(self.post(payload).status_code, 201)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.other_token}')
        self.assertEqual(self.post(payload).status_code, 409)
        self.assertEqual(self.client.get(self.url).data['count'], 0)
        self.assertEqual(Order.objects.count(), 1)
        self.assertEqual(OrderItem.objects.count(), 1)
        self.assert_inventory(0, 6)

    def test_failure_writing_items_rolls_back_order_and_all_decrements(self):
        with patch.object(OrderItem.objects, 'bulk_create', side_effect=IntegrityError):
            with self.assertRaises(IntegrityError):
                self.post([self.item(self.first, 2), self.item(self.second, 3)])
        self.assertFalse(Order.objects.exists())
        self.assertFalse(OrderItem.objects.exists())
        self.assert_inventory(8, 6)
