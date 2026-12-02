import os
import runpy
from pathlib import Path
from secrets import token_urlsafe
from unittest.mock import patch

from django.core.exceptions import ImproperlyConfigured
from django.test import Client, SimpleTestCase, override_settings


class EnvironmentSettingsTests(SimpleTestCase):
    def load(self, **environment):
        with patch.dict(os.environ, environment, clear=True):
            return runpy.run_path(str(Path(__file__).with_name('settings.py')))

    def test_default_profile_requires_secret_and_explicit_hosts(self):
        with self.assertRaisesMessage(ImproperlyConfigured, 'DJANGO_SECRET_KEY is required'):
            self.load()
        for hosts in ('', '*'):
            with self.subTest(hosts=hosts):
                with self.assertRaisesMessage(ImproperlyConfigured, 'Set explicit DJANGO_ALLOWED_HOSTS'):
                    self.load(DJANGO_SECRET_KEY=token_urlsafe(48), DJANGO_ALLOWED_HOSTS=hosts)

    def test_secure_profile_uses_env_and_disables_local_defaults(self):
        profile = self.load(
            DJANGO_SECRET_KEY=token_urlsafe(48), DJANGO_JWT_SIGNING_KEY=token_urlsafe(48),
            DJANGO_ALLOWED_HOSTS=' store.example.test, ',
            DJANGO_CSRF_TRUSTED_ORIGINS='https://store.example.test',
            DJANGO_DB_PATH='db-other.sqlite3',
        )
        self.assertFalse(profile['DEBUG'])
        self.assertEqual(profile['ALLOWED_HOSTS'], ['store.example.test'])
        self.assertEqual(profile['CORS_ALLOWED_ORIGINS'], [])
        self.assertEqual(profile['CSRF_TRUSTED_ORIGINS'], ['https://store.example.test'])
        self.assertEqual(profile['DATABASES']['default']['NAME'].name, 'db-other.sqlite3')
        for setting in ('SECURE_SSL_REDIRECT', 'SESSION_COOKIE_SECURE', 'CSRF_COOKIE_SECURE', 'CSRF_COOKIE_HTTPONLY'):
            self.assertTrue(profile[setting])
        self.assertGreater(profile['SECURE_HSTS_SECONDS'], 0)

    def test_local_profile_needs_explicit_debug_and_allows_loopback_defaults(self):
        profile = self.load(DJANGO_DEBUG='1')
        self.assertTrue(profile['DEBUG'])
        self.assertTrue(profile['SECRET_KEY'])
        self.assertIn('127.0.0.1', profile['ALLOWED_HOSTS'])
        self.assertFalse(profile['SECURE_SSL_REDIRECT'])


class RequestSecurityTests(SimpleTestCase):
    @override_settings(CORS_ALLOWED_ORIGINS=['http://localhost:5185'])
    def test_preflight_only_advertises_allowlisted_origins(self):
        for origin in ('http://localhost:5185', 'https://unlisted.example.test'):
            response = self.client.options(
                '/api/orders/', HTTP_ORIGIN=origin, HTTP_ACCESS_CONTROL_REQUEST_METHOD='POST',
                HTTP_ACCESS_CONTROL_REQUEST_HEADERS='authorization,content-type',
            )
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.headers.get('Access-Control-Allow-Origin'),
                             origin if origin == 'http://localhost:5185' else None)
            self.assertNotIn('Access-Control-Allow-Credentials', response.headers)

    @override_settings(CSRF_COOKIE_SECURE=True, CSRF_COOKIE_HTTPONLY=True)
    def test_admin_requires_csrf_and_sets_protected_csrf_cookie(self):
        client = Client(enforce_csrf_checks=True)
        page = client.get('/admin/login/', secure=True)
        self.assertEqual(page.status_code, 200)
        self.assertTrue(page.cookies['csrftoken']['secure'])
        self.assertTrue(page.cookies['csrftoken']['httponly'])
        self.assertEqual(client.post('/admin/login/', secure=True).status_code, 403)

    @override_settings(DEBUG=False, ALLOWED_HOSTS=['testserver'])
    def test_django_rejects_unknown_hosts_and_has_no_debug_trace(self):
        self.assertEqual(self.client.get('/api/products/', HTTP_HOST='unlisted.example.test').status_code, 400)
        response = self.client.get('/unregistered-route/')
        self.assertEqual(response.status_code, 404)
        self.assertNotContains(response, 'Traceback', status_code=404)
        self.assertNotContains(response, 'urlpatterns', status_code=404)
