from django.contrib import admin

from .models import Category, Order, OrderItem, Product


class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ("number", "customer_name", "status", "total", "created_at")
    list_filter = ("status", "created_at")
    search_fields = ("number", "customer_name", "customer_email")
    inlines = [OrderItemInline]


admin.site.register(Category)
admin.site.register(Product)
