import os
from datetime import timedelta
from pathlib import Path

from django.core.management.utils import get_random_secret_key

from .settings import *

fixture_dir = Path(os.environ['LAB15_PHASE03_TEST_DIR']).resolve()
if not fixture_dir.is_relative_to(BASE_DIR.parent / '.runtime'):
    raise ValueError('The browser fixture must use an isolated Lab15 runtime directory.')

DATABASES = {
    'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': fixture_dir / 'db.sqlite3'},
}
MEDIA_ROOT = fixture_dir / 'media'
CORS_ALLOWED_ORIGINS = ['http://localhost:5187']
SIMPLE_JWT = {
    **SIMPLE_JWT,
    'SIGNING_KEY': get_random_secret_key(),
    'ACCESS_TOKEN_LIFETIME': timedelta(seconds=7),
}
