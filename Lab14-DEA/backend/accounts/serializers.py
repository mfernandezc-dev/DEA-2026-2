from django.contrib.auth import get_user_model
from rest_framework import serializers

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'username', 'first_name', 'last_name', 'is_staff']
        read_only_fields = fields


class CredentialField(serializers.CharField):
    def to_internal_value(self, data):
        if not isinstance(data, str):
            self.fail('invalid')
        return super().to_internal_value(data)


class CredentialsSerializer(serializers.Serializer):
    username = CredentialField(
        max_length=User._meta.get_field(User.USERNAME_FIELD).max_length
    )
    password = CredentialField(write_only=True, trim_whitespace=False)
