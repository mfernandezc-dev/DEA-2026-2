from django.db.models.deletion import ProtectedError
from rest_framework import status, viewsets
from rest_framework.exceptions import APIException
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAdminUser, SAFE_METHODS

from .models import Category, Product
from .serializers import CategorySerializer, ProductSerializer


class CategoryProtected(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = (
        'This category has products. Reassign or delete them first.'
    )
    default_code = 'category_protected'


class ProductProtected(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = 'This product belongs to an order and cannot be deleted.'
    default_code = 'product_protected'


class CatalogViewSet(viewsets.ModelViewSet):
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_permissions(self):
        permission = AllowAny if self.request.method in SAFE_METHODS else IsAdminUser
        return [permission()]


class CategoryViewSet(CatalogViewSet):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer

    def perform_destroy(self, instance):
        try:
            instance.delete()
        except ProtectedError as error:
            raise CategoryProtected() from error


class ProductViewSet(CatalogViewSet):
    queryset = Product.objects.select_related('category')
    serializer_class = ProductSerializer

    def perform_destroy(self, instance):
        try:
            instance.delete()
        except ProtectedError as error:
            raise ProductProtected() from error
