import os

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction


class Command(BaseCommand):
    help = 'Create two synthetic customers and one store staff user from local environment variables.'

    @transaction.atomic
    def handle(self, *args, **options):
        users = get_user_model()
        fixtures = (
            ('lab15-customer-a', False, 'LAB15_CUSTOMER_A_PASSWORD'),
            ('lab15-customer-b', False, 'LAB15_CUSTOMER_B_PASSWORD'),
            ('lab15-store-staff', True, 'LAB15_STORE_STAFF_PASSWORD'),
        )
        for username, is_staff, variable in fixtures:
            password = os.environ.get(variable)
            if not password:
                raise CommandError(f'Set {variable} in the local environment.')
            existing = users.objects.filter(username=username).first()
            if existing:
                if (existing.is_staff != is_staff or existing.is_superuser
                        or not existing.is_active or not existing.check_password(password)):
                    raise CommandError(f'The existing account {username} differs from the fixture.')
                continue

            user = users(username=username, is_staff=is_staff)
            try:
                validate_password(password, user)
            except ValidationError as error:
                raise CommandError(f'Choose a stronger password for {variable}.') from error
            user.set_password(password)
            user.save()

        self.stdout.write(self.style.SUCCESS('Three local JWT test users are ready.'))
