from django.contrib.auth import get_user_model
from django.test import override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase


@override_settings(PASSWORD_HASHERS=['django.contrib.auth.hashers.MD5PasswordHasher'])
class LoginTests(APITestCase):
    password = '  test-fixture-only  '

    @classmethod
    def setUpTestData(cls):
        user_model = get_user_model()
        cls.user = user_model.objects.create_user(
            username='account-test', password=cls.password,
            first_name='Test', last_name='Account', email='fixture@example.test',
        )
        cls.inactive_user = user_model.objects.create_user(
            username='inactive-test', password=cls.password, is_active=False,
        )

    def setUp(self):
        self.url = reverse('accounts:login')

    def login(self, **fields):
        return self.client.post(self.url, fields, format='json')

    def test_login_returns_only_identity_and_generated_token(self):
        response = self.login(username=self.user.username, password=self.password)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json(), {
            'user': {
                'id': self.user.pk,
                'username': self.user.username,
                'first_name': 'Test',
                'last_name': 'Account',
                'is_staff': False,
            },
            'token': Token.objects.get(user=self.user).key,
        })
        self.assertNotIn(self.password.strip(), response.content.decode())
        self.assertNotIn(self.user.password, response.content.decode())
        self.assertIn('no-store', response.headers['Cache-Control'])

    def test_login_reuses_the_same_token(self):
        first = self.login(username=self.user.username, password=self.password)
        second = self.login(username=self.user.username, password=self.password)
        self.assertEqual(first.status_code, status.HTTP_200_OK)
        self.assertEqual(second.status_code, status.HTTP_200_OK)
        self.assertEqual(first.json()['token'], second.json()['token'])
        self.assertEqual(Token.objects.filter(user=self.user).count(), 1)

    def test_incorrect_unknown_and_inactive_credentials_have_same_response(self):
        cases = [
            (self.user.username, 'incorrect-test-value'),
            ('unknown-test', self.password),
            (self.inactive_user.username, self.password),
        ]
        for username, password in cases:
            with self.subTest(username=username):
                response = self.login(username=username, password=password)
                self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
                self.assertEqual(response.json(), {'detail': 'Invalid username or password.'})
                self.assertEqual(response.headers['WWW-Authenticate'], 'Token')
        self.assertFalse(Token.objects.exists())

    def test_missing_fields_return_bad_request(self):
        cases = [
            ({}, {'username', 'password'}),
            ({'username': self.user.username}, {'password'}),
            ({'password': self.password}, {'username'}),
        ]
        for payload, missing in cases:
            with self.subTest(missing=missing):
                response = self.login(**payload)
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertEqual(set(response.json()), missing)
        self.assertFalse(Token.objects.exists())

    def test_invalid_fields_return_bad_request_without_echoing_values(self):
        for field, value in (
            ('username', ''), ('username', 'x' * 151), ('username', 12),
            ('password', ''), ('password', None), ('password', ['invalid-test-value']),
        ):
            with self.subTest(field=field, input_type=type(value).__name__):
                payload = {'username': self.user.username, 'password': self.password}
                payload[field] = value
                response = self.login(**payload)
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertEqual(set(response.json()), {field})
                self.assertNotIn('invalid-test-value', response.content.decode())
                self.assertNotIn(self.password.strip(), response.content.decode())
        self.assertFalse(Token.objects.exists())

    def test_token_authentication_and_anonymous_catalog_still_work(self):
        catalog_url = reverse('product-list')
        self.assertEqual(self.client.get(catalog_url).status_code, status.HTTP_200_OK)
        token = Token.objects.create(user=self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {token.key}')
        response = self.client.get(catalog_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.renderer_context['request'].user, self.user)
        self.client.credentials(HTTP_AUTHORIZATION='Token invalid-test-token')
        self.assertEqual(self.client.get(catalog_url).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_login_accepts_only_post_for_credentials(self):
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
