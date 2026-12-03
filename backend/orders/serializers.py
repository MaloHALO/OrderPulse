from rest_framework import serializers

from .models import Category, Order, OrderItem, Product


class CategorySerializer(serializers.ModelSerializer):
    products_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Category
        fields = ("id", "name", "slug", "products_count")


class ProductSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True)

    class Meta:
        model = Product
        fields = ("id", "name", "sku", "price", "category", "category_name")


class OrderItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    product_sku = serializers.CharField(source="product.sku", read_only=True)
    subtotal = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = OrderItem
        fields = ("id", "product", "product_name", "product_sku", "quantity", "unit_price", "subtotal")
        read_only_fields = ("id", "unit_price")

    def validate_product(self, value):
        if not value:
            raise serializers.ValidationError("Товар не найден.")
        return value


class OrderSerializer(serializers.ModelSerializer):
    """Полное представление заказа: для карточки и форм создания/редактирования."""

    items = OrderItemSerializer(many=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    items_count = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = (
            "id", "number", "customer_name", "customer_email", "status", "status_label",
            "total", "created_at", "comment", "items", "items_count",
        )
        read_only_fields = ("id", "number", "total", "created_at")

    def get_items_count(self, obj) -> int:
        return sum(i.quantity for i in obj.items.all())

    def validate_items(self, items):
        if not items:
            raise serializers.ValidationError("Заказ должен содержать хотя бы одну позицию.")
        return items

    def _save_items(self, order, items_data):
        order.items.all().delete()
        for item in items_data:
            product = item["product"]
            OrderItem.objects.create(
                order=order, product=product,
                quantity=item["quantity"], unit_price=product.price,
            )
        order.recalculate_total()
        order.save(update_fields=["total"])

    def create(self, validated_data):
        items_data = validated_data.pop("items")
        validated_data["number"] = Order.generate_number()
        order = Order.objects.create(**validated_data)
        self._save_items(order, items_data)
        return order

    def update(self, instance, validated_data):
        items_data = validated_data.pop("items", None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        if items_data is not None:
            self._save_items(instance, items_data)
        return instance


class OrderListSerializer(serializers.ModelSerializer):
    """Облегчённое представление для таблицы списка заказов."""

    status_label = serializers.CharField(source="get_status_display", read_only=True)
    items_count = serializers.SerializerMethodField()
    top_product = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = (
            "id", "number", "customer_name", "customer_email", "status", "status_label",
            "total", "created_at", "items_count", "top_product",
        )

    def get_items_count(self, obj) -> int:
        return sum(i.quantity for i in obj.items.all())

    def get_top_product(self, obj) -> str | None:
        items = list(obj.items.all())
        if not items:
            return None
        top = max(items, key=lambda i: i.subtotal)
        return top.product.name
