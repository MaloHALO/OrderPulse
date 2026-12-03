from django.db.models import Count
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated

from .models import Category, Order, Product
from .permissions import IsAdminRole
from .serializers import (
    CategorySerializer,
    OrderListSerializer,
    OrderSerializer,
    ProductSerializer,
)


@extend_schema_view(
    list=extend_schema(tags=["Справочники"], summary="Список категорий"),
    retrieve=extend_schema(tags=["Справочники"], summary="Категория по id"),
)
class CategoryViewSet(viewsets.ReadOnlyModelViewSet):
    """Справочник категорий (для фильтров и форм)."""

    permission_classes = [IsAuthenticated]
    serializer_class = CategorySerializer
    pagination_class = None

    def get_queryset(self):
        return Category.objects.annotate(products_count=Count("products"))


@extend_schema_view(
    list=extend_schema(tags=["Справочники"], summary="Список товаров (?category=<id>)"),
    retrieve=extend_schema(tags=["Справочники"], summary="Товар по id"),
)
class ProductViewSet(viewsets.ReadOnlyModelViewSet):
    """Справочник товаров (для форм заказов)."""

    permission_classes = [IsAuthenticated]
    serializer_class = ProductSerializer
    pagination_class = None

    def get_queryset(self):
        qs = Product.objects.select_related("category")
        category = self.request.query_params.get("category")
        if category:
            qs = qs.filter(category_id=category)
        return qs


@extend_schema_view(
    list=extend_schema(tags=["Заказы"], summary="Список заказов (фильтры, поиск, сортировка, пагинация)"),
    retrieve=extend_schema(tags=["Заказы"], summary="Заказ с позициями"),
    create=extend_schema(tags=["Заказы"], summary="Создать заказ (администратор)"),
    update=extend_schema(tags=["Заказы"], summary="Изменить заказ (администратор)"),
    partial_update=extend_schema(tags=["Заказы"], summary="Частично изменить заказ (администратор)"),
    destroy=extend_schema(tags=["Заказы"], summary="Удалить заказ (администратор)"),
)
class OrderViewSet(viewsets.ModelViewSet):
    """CRUD заказов.

    Просмотр — любой авторизованный пользователь;
    создание/изменение/удаление — только администратор.
    """

    permission_classes = [IsAuthenticated]
    queryset = Order.objects.prefetch_related("items__product")

    def get_permissions(self):
        if self.action in ("create", "update", "partial_update", "destroy"):
            return [IsAuthenticated(), IsAdminRole()]
        return super().get_permissions()

    def get_serializer_class(self):
        if self.action == "list":
            return OrderListSerializer
        return OrderSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params

        search = params.get("search")
        if search:
            from django.db.models import Q

            qs = qs.filter(
                Q(number__icontains=search)
                | Q(customer_name__icontains=search)
                | Q(customer_email__icontains=search)
            )
        status = params.get("status")
        if status:
            qs = qs.filter(status__in=[s for s in status.split(",") if s])
        category = params.get("category")
        if category:
            qs = qs.filter(items__product__category_id=category).distinct()
        date_from = params.get("date_from")
        date_to = params.get("date_to")
        if date_from:
            qs = qs.filter(created_at__date__gte=date_from)
        if date_to:
            qs = qs.filter(created_at__date__lte=date_to)

        ordering = params.get("ordering", "-created_at")
        allowed = {"created_at", "-created_at", "total", "-total", "number", "-number", "status", "-status"}
        if ordering in allowed:
            qs = qs.order_by(ordering)
        return qs
