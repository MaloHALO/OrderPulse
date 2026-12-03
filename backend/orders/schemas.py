"""
Схемы ответов статистических эндпоинтов для OpenAPI-документации (drf-spectacular).
Используются только для описания контракта API — данные сериализуются вручную в stats.py.
"""
from rest_framework import serializers


# --------------------------------------------------------------------------- #
#  Сводка (summary)                                                            #
# --------------------------------------------------------------------------- #
class KpiSchema(serializers.Serializer):
    orders = serializers.IntegerField(help_text="Количество заказов")
    revenue = serializers.FloatField(help_text="Выручка, ₽ (без отменённых)")
    avg_check = serializers.FloatField(help_text="Средний чек, ₽")
    cancelled = serializers.IntegerField(help_text="Число отменённых заказов")
    cancel_rate = serializers.FloatField(help_text="Доля отмен, %")


class DeltasSchema(serializers.Serializer):
    revenue = serializers.FloatField(allow_null=True, help_text="Изменение выручки к прошлому периоду, %")
    orders = serializers.FloatField(allow_null=True)
    avg_check = serializers.FloatField(allow_null=True)
    cancel_rate = serializers.FloatField(allow_null=True)


class PeriodSchema(serializers.Serializer):
    from_ = serializers.DateField(source="from", help_text="Начало периода")
    to = serializers.DateField(help_text="Конец периода")

    def to_internal_value(self, data):
        return data


class SparkSchema(serializers.Serializer):
    labels = serializers.ListField(child=serializers.DateField(), help_text="Дни периода (ISO)")
    revenue = serializers.ListField(child=serializers.FloatField(), help_text="Выручка по дням, ₽")
    orders = serializers.ListField(child=serializers.IntegerField(), help_text="Заказы по дням")


class SummaryResponseSchema(serializers.Serializer):
    period = PeriodSchema()
    current = KpiSchema()
    previous = KpiSchema()
    deltas = DeltasSchema()
    spark = SparkSchema()


# --------------------------------------------------------------------------- #
#  Временная шкала (timeline)                                                  #
# --------------------------------------------------------------------------- #
class TimelinePointSchema(serializers.Serializer):
    period = serializers.DateField(help_text="Начало периода агрегации (день/понедельник/1-е число)")
    revenue = serializers.FloatField(help_text="Выручка, ₽")
    orders = serializers.IntegerField(help_text="Количество заказов")
    avg_check = serializers.FloatField(help_text="Средний чек, ₽")


class TimelineResponseSchema(serializers.Serializer):
    interval = serializers.CharField(help_text="day | week | month")
    data = TimelinePointSchema(many=True)


# --------------------------------------------------------------------------- #
#  Распределения                                                               #
# --------------------------------------------------------------------------- #
class StatusSliceSchema(serializers.Serializer):
    status = serializers.CharField(help_text="Код статуса")
    label = serializers.CharField(help_text="Название статуса (рус.)")
    count = serializers.IntegerField()
    revenue = serializers.FloatField(help_text="Выручка, ₽ (0 для отменённых)")


class ByStatusResponseSchema(serializers.Serializer):
    data = StatusSliceSchema(many=True)


class CategorySliceSchema(serializers.Serializer):
    category_id = serializers.IntegerField()
    category = serializers.CharField()
    revenue = serializers.FloatField(help_text="Выручка, ₽")
    orders = serializers.IntegerField(help_text="Заказов, содержащих категорию")
    quantity = serializers.IntegerField(help_text="Продано товаров, шт.")


class ByCategoryResponseSchema(serializers.Serializer):
    data = CategorySliceSchema(many=True)


class TopProductSchema(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    sku = serializers.CharField(help_text="Артикул")
    category = serializers.CharField()
    revenue = serializers.FloatField(help_text="Выручка, ₽")
    quantity = serializers.IntegerField(help_text="Продано, шт.")
    orders = serializers.IntegerField(help_text="В скольких заказах встречался")


class TopProductsResponseSchema(serializers.Serializer):
    data = TopProductSchema(many=True)


# --------------------------------------------------------------------------- #
#  Тепловая карта                                                              #
# --------------------------------------------------------------------------- #
class HourlyResponseSchema(serializers.Serializer):
    matrix = serializers.ListField(
        child=serializers.ListField(child=serializers.IntegerField()),
        help_text="7 строк (пн..вс) × 24 столбца (часы) — количество заказов",
    )
    max = serializers.IntegerField(help_text="Максимум по матрице (для масштабирования цвета)")
