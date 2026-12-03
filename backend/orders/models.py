from django.core.validators import MinValueValidator
from django.db import models
from django.utils import timezone


class Category(models.Model):
    """Категория товаров интернет-магазина."""

    name = models.CharField(max_length=100, unique=True, verbose_name="Название")
    slug = models.SlugField(max_length=100, unique=True)

    class Meta:
        verbose_name = "Категория"
        verbose_name_plural = "Категории"
        ordering = ("name",)

    def __str__(self):
        return self.name


class Product(models.Model):
    """Товар каталога."""

    name = models.CharField(max_length=200, verbose_name="Название")
    sku = models.CharField(max_length=32, unique=True, verbose_name="Артикул")
    category = models.ForeignKey(
        Category, on_delete=models.CASCADE, related_name="products", verbose_name="Категория"
    )
    price = models.DecimalField(
        max_digits=10, decimal_places=2, validators=[MinValueValidator(0)], verbose_name="Цена"
    )

    class Meta:
        verbose_name = "Товар"
        verbose_name_plural = "Товары"
        ordering = ("name",)

    def __str__(self):
        return f"{self.name} ({self.sku})"


class Order(models.Model):
    """Заказ покупателя."""

    class Status(models.TextChoices):
        NEW = "new", "Новый"
        PROCESSING = "processing", "В обработке"
        PAID = "paid", "Оплачен"
        SHIPPED = "shipped", "Доставляется"
        COMPLETED = "completed", "Выполнен"
        CANCELLED = "cancelled", "Отменён"

    number = models.CharField(max_length=32, unique=True, verbose_name="Номер заказа")
    customer_name = models.CharField(max_length=200, verbose_name="Покупатель")
    customer_email = models.EmailField(verbose_name="Email покупателя")
    status = models.CharField(
        max_length=16, choices=Status.choices, default=Status.NEW, db_index=True, verbose_name="Статус"
    )
    total = models.DecimalField(
        max_digits=12, decimal_places=2, default=0, validators=[MinValueValidator(0)], verbose_name="Сумма"
    )
    created_at = models.DateTimeField(default=timezone.now, db_index=True, verbose_name="Дата создания")
    comment = models.TextField(blank=True, default="", verbose_name="Комментарий")

    class Meta:
        verbose_name = "Заказ"
        verbose_name_plural = "Заказы"
        ordering = ("-created_at",)

    def __str__(self):
        return self.number

    @classmethod
    def generate_number(cls) -> str:
        """Генерирует следующий номер вида ORD-2026-000123."""
        from django.utils import timezone

        year = timezone.now().year
        last = (
            cls.objects.filter(number__startswith=f"ORD-{year}-")
            .order_by("-number")
            .values_list("number", flat=True)
            .first()
        )
        seq = int(last.split("-")[-1]) + 1 if last else 1
        return f"ORD-{year}-{seq:06d}"

    def recalculate_total(self):
        """Пересчитывает сумму заказа по позициям."""
        agg = self.items.aggregate(total=models.Sum(models.F("quantity") * models.F("unit_price"), output_field=models.DecimalField()))
        self.total = agg["total"] or 0
        return self.total


class OrderItem(models.Model):
    """Позиция заказа: товар + количество."""

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items", verbose_name="Заказ")
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="order_items", verbose_name="Товар")
    quantity = models.PositiveIntegerField(validators=[MinValueValidator(1)], verbose_name="Количество")
    unit_price = models.DecimalField(max_digits=10, decimal_places=2, verbose_name="Цена за единицу")

    class Meta:
        verbose_name = "Позиция заказа"
        verbose_name_plural = "Позиции заказов"

    @property
    def subtotal(self):
        return self.quantity * self.unit_price

    def __str__(self):
        return f"{self.order.number}: {self.product.name} x{self.quantity}"
