from datetime import timedelta
from secrets import token_urlsafe
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from .throttles import TokenObtainThrottle, TokenRefreshThrottle


@override_settings(PASSWORD_HASHERS=['django.contrib.auth.hashers.MD5PasswordHasher'])
class LoginTests(APITestCase):
    password = f'  {token_urlsafe(24)}  '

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
        cache.clear()
        self.url = reverse('token_obtain_pair')
        self.refresh_url = reverse('token_refresh')

    def login(self, **fields):
        return self.client.post(self.url, fields, format='json')

    def test_login_returns_only_identity_and_generated_token_pair(self):
        response = self.login(username=self.user.username, password=self.password)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertEqual(set(data), {'user', 'access', 'refresh'})
        self.assertEqual(data['user'], {
            'id': self.user.pk,
            'username': self.user.username,
            'first_name': 'Test',
            'last_name': 'Account',
            'is_staff': False,
        })
        for token_class, name, duration in [
            (AccessToken, 'access', 300), (RefreshToken, 'refresh', 86400),
        ]:
            claims = token_class(data[name])
            self.assertEqual(claims['user_id'], str(self.user.pk))
            self.assertEqual(claims['exp'] - claims['iat'], duration)
        self.assertFalse(self.password.strip() in response.content.decode())
        self.assertFalse(self.user.password in response.content.decode())
        self.assertIn('no-store', response.headers['Cache-Control'])

    def test_login_issues_a_distinct_pair_each_time(self):
        first = self.login(username=self.user.username, password=self.password)
        second = self.login(username=self.user.username, password=self.password)
        self.assertEqual(first.status_code, status.HTTP_200_OK)
        self.assertEqual(second.status_code, status.HTTP_200_OK)
        for name in ('access', 'refresh'):
            self.assertTrue(first.json()[name] != second.json()[name])

    def test_incorrect_unknown_and_inactive_credentials_have_same_response(self):
        cases = [
            (self.user.username, 'incorrect-test-value'),
            ('unknown-test', self.password),
            (self.inactive_user.username, self.password),
        ]
        responses = []
        for username, password in cases:
            with self.subTest(username=username):
                response = self.login(username=username, password=password)
                self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
                self.assertEqual(set(response.json()), {'detail'})
                self.assertTrue(response.headers['WWW-Authenticate'].startswith('Bearer'))
                responses.append(response.json())
        self.assertEqual(responses[1:], responses[:1] * 2)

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
                self.assertFalse(self.password.strip() in response.content.decode())

    def test_token_authentication_and_anonymous_catalog_still_work(self):
        catalog_url = reverse('product-list')
        self.assertEqual(self.client.get(catalog_url).status_code, status.HTTP_200_OK)
        token = AccessToken.for_user(self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        response = self.client.get(catalog_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.renderer_context['request'].user, self.user)
        self.client.credentials(HTTP_AUTHORIZATION='Bearer invalid-test-token')
        self.assertEqual(self.client.get(catalog_url).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_valid_refresh_issues_a_new_access_token(self):
        pair = self.login(username=self.user.username, password=self.password).json()
        response = self.client.post(self.refresh_url, {'refresh': pair['refresh']}, 'json')
        self.assertEqual(response.status_code, 200)
        self.assertIn('no-store', response.headers['Cache-Control'])
        self.assertEqual(set(response.json()), {'access'})
        self.assertTrue(response.json()['access'] != pair['access'])
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.json()['access']}")
        self.assertEqual(self.client.get(reverse('orders:list-create')).status_code, 200)

    def test_refresh_rejects_invalid_expired_and_wrong_token_type(self):
        expired = RefreshToken.for_user(self.user)
        expired.set_exp(lifetime=timedelta(seconds=-1))
        for label, token in (
            ('malformed', 'invalid'),
            ('expired', str(expired)),
            ('access', str(AccessToken.for_user(self.user))),
        ):
            with self.subTest(kind=label):
                response = self.client.post(self.refresh_url, {'refresh': token}, 'json')
                self.assertEqual(response.status_code, 401)

    def test_protected_route_rejects_invalid_expired_and_altered_access(self):
        valid = str(AccessToken.for_user(self.user))
        header, payload, signature = valid.split('.')
        altered = 'A' if signature[0] != 'A' else 'B'
        expired = AccessToken.for_user(self.user)
        expired.set_exp(lifetime=timedelta(seconds=-1))
        for label, authorization in (
            ('malformed', 'Bearer invalid'),
            ('expired', f'Bearer {expired}'),
            ('altered', f'Bearer {header}.{payload}.{altered}{signature[1:]}'),
            ('refresh', f'Bearer {RefreshToken.for_user(self.user)}'),
            ('legacy scheme', f'Token {valid}'),
        ):
            with self.subTest(kind=label):
                self.client.credentials(HTTP_AUTHORIZATION=authorization)
                self.assertEqual(self.client.get(reverse('orders:list-create')).status_code, 401)

    def test_role_fields_in_token_request_do_not_grant_staff_access(self):
        response = self.login(
            username=self.user.username, password=self.password,
            is_staff=True, is_superuser=True,
        )
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()['user']['is_staff'])
        self.user.refresh_from_db()
        self.assertFalse(self.user.is_staff)
        self.assertFalse(self.user.is_superuser)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.json()['access']}")
        self.assertEqual(self.client.post(reverse('product-list'), {}, 'json').status_code, 403)

    def test_login_accepts_only_post_for_credentials(self):
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertEqual(self.client.get(self.refresh_url).status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

    def test_legacy_login_is_not_available(self):
        self.assertEqual(self.client.post('/api/auth/login/', {}, 'json').status_code, 404)

    @patch.object(TokenObtainThrottle, 'get_rate', return_value='2/min')
    def test_login_limits_attempts_by_peer_and_does_not_trust_forwarded_headers(self, _):
        for attempt in range(2):
            response = self.client.post(
                self.url, {'username': self.user.username, 'password': 'incorrect'}, 'json',
                REMOTE_ADDR='192.0.2.10', HTTP_X_FORWARDED_FOR=f'198.51.100.{attempt + 1}',
            )
            self.assertEqual(response.status_code, 401)
        credentials = {'username': self.user.username, 'password': self.password}
        blocked = self.client.post(self.url, credentials, 'json', REMOTE_ADDR='192.0.2.10')
        self.assertEqual(blocked.status_code, 429)
        self.assertGreater(int(blocked['Retry-After']), 0)
        allowed = self.client.post(self.url, credentials, 'json', REMOTE_ADDR='192.0.2.11')
        self.assertEqual(allowed.status_code, 200)

    @patch.object(TokenRefreshThrottle, 'get_rate', return_value='1/min')
    def test_refresh_has_a_separate_limit(self, _):
        pair = self.login(username=self.user.username, password=self.password).json()
        payload = {'refresh': pair['refresh']}
        self.assertEqual(self.client.post(self.refresh_url, payload, 'json').status_code, 200)
        self.assertEqual(self.client.post(self.refresh_url, payload, 'json').status_code, 429)
        self.assertEqual(self.login(username=self.user.username, password=self.password).status_code, 200)
