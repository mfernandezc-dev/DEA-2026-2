from rest_framework import serializers

from .models import Order, OrderItem
from .services import create_order


class PositiveIntegerInput(serializers.IntegerField):
    def to_internal_value(self, data):
        if type(data) is not int:
            self.fail('invalid')
        return super().to_internal_value(data)


class OrderItemInputSerializer(serializers.Serializer):
    product_id = PositiveIntegerInput(min_value=1, max_value=9223372036854775807)
    quantity = PositiveIntegerInput(min_value=1, max_value=2147483647)


class OrderCreateSerializer(serializers.Serializer):
    items = OrderItemInputSerializer(many=True, allow_empty=False)

    def validate_items(self, items):
        if len({item['product_id'] for item in items}) != len(items):
            raise serializers.ValidationError('Each product may appear only once.')
        return items

    def create(self, validated_data):
        return create_order(user=self.context['request'].user, items=validated_data['items'])


class OrderItemSerializer(serializers.ModelSerializer):
    product_id = serializers.IntegerField(read_only=True)
    product = serializers.CharField(source='product.name', read_only=True)
    subtotal = serializers.DecimalField(max_digits=24, decimal_places=2, read_only=True)

    class Meta:
        model = OrderItem
        fields = ['product_id', 'product', 'quantity', 'unit_price', 'subtotal']


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    total = serializers.DecimalField(max_digits=28, decimal_places=2, read_only=True)

    class Meta:
        model = Order
        fields = ['id', 'created_at', 'status', 'items', 'total']
