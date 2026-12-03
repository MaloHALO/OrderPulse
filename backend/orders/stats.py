"""
Расчёт статистики заказов для графиков SPA.

Общее правило: в выручке НЕ учитываются отменённые заказы.
Все эндпоинты принимают фильтры ?date_from=YYYY-MM-DD&date_to=YYYY-MM-DD,
?status=..., ?category=<id>.
"""
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from django.conf import settings
from django.db.models import (
    Count,
    DecimalField,
    F,
    IntegerField,
    Q,
    Sum,
    Value,
)
from django.db.models.functions import (
    ExtractHour,
    ExtractIsoWeekDay,
    TruncDate,
    TruncMonth,
    TruncWeek,
)
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Order, OrderItem
from .schemas import (
    ByCategoryResponseSchema,
    ByStatusResponseSchema,
    HourlyResponseSchema,
    SummaryResponseSchema,
    TimelineResponseSchema,
    TopProductsResponseSchema,
)

TZ = ZoneInfo(settings.TIME_ZONE)
VALID_INTERVALS = {"day": TruncDate, "week": TruncWeek, "month": TruncMonth}
STATUS_LABELS = dict(Order.Status.choices)

# Общие query-параметры статистических эндпоинтов (для OpenAPI-документации)
STATS_PARAMS = [
    OpenApiParameter("date_from", OpenApiTypes.DATE,
                     description="Начало периода (включительно). По умолчанию — 30 дней назад."),
    OpenApiParameter("date_to", OpenApiTypes.DATE,
                     description="Конец периода (включительно). По умолчанию — сегодня."),
    OpenApiParameter("status", OpenApiTypes.STR,
                     description="Фильтр по статусам заказа, через запятую (new, processing, paid, shipped, completed, cancelled)."),
    OpenApiParameter("category", OpenApiTypes.INT,
                     description="Фильтр по id категории (заказы, содержащие товары категории)."),
]


# --------------------------------------------------------------------------- #
#  Вспомогательные функции                                                     #
# --------------------------------------------------------------------------- #
def parse_range(request):
    """Возвращает (dt_from, dt_to) — границы периода в локальной таймзоне.

    По умолчанию — последние 30 дней включая сегодня.
    """
    today = datetime.now(TZ).date()
    date_from = request.query_params.get("date_from")
    date_to = request.query_params.get("date_to")
    try:
        d_from = date.fromisoformat(date_from) if date_from else today - timedelta(days=29)
        d_to = date.fromisoformat(date_to) if date_to else today
    except ValueError:
        d_from, d_to = today - timedelta(days=29), today
    if d_from > d_to:
        d_from, d_to = d_to, d_from
    dt_from = datetime.combine(d_from, time.min, tzinfo=TZ)
    dt_to = datetime.combine(d_to, time.max, tzinfo=TZ)
    return dt_from, dt_to


def base_queryset(request, dt_from, dt_to):
    """Заказы за период с учётом дополнительных фильтров."""
    qs = Order.objects.filter(created_at__gte=dt_from, created_at__lte=dt_to)
    status = request.query_params.get("status")
    category = request.query_params.get("category")
    if status:
        qs = qs.filter(status__in=[s for s in status.split(",") if s])
    if category:
        qs = qs.filter(items__product__category_id=category).distinct()
    return qs


def items_queryset(qs):
    """Позиции заказов выборки (без отменённых заказов)."""
    return OrderItem.objects.filter(order__in=qs.exclude(status=Order.Status.CANCELLED))


def daterange(d_from: date, d_to: date):
    d = d_from
    while d <= d_to:
        yield d
        d += timedelta(days=1)


def monthrange(d_from: date, d_to: date):
    y, m = d_from.year, d_from.month
    while (y, m) <= (d_to.year, d_to.month):
        yield date(y, m, 1)
        m += 1
        if m == 13:
            y, m = y + 1, 1


def pct_change(current, previous):
    """Процентное изменение; None если сравнивать не с чем."""
    if previous in (0, None) or previous == Decimal(0):
        return None
    return round(float((current - previous) / previous * 100), 1)


# --------------------------------------------------------------------------- #
#  Сводка (KPI + спарклайны)                                                   #
# --------------------------------------------------------------------------- #
class SummaryStatsView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Статистика"],
        summary="Сводка KPI за период",
        description=(
            "Выручка, количество заказов, средний чек и доля отмен — с дельтами "
            "к предыдущему периоду той же длины и дневными спарклайнами для KPI-карточек."
        ),
        parameters=STATS_PARAMS,
        responses=SummaryResponseSchema,
    )
    def get(self, request):
        dt_from, dt_to = parse_range(request)
        length = (dt_to.date() - dt_from.date()).days + 1
        prev_to = dt_from - timedelta(seconds=1)
        prev_from = prev_to - timedelta(days=length - 1)

        qs = base_queryset(request, dt_from, dt_to)
        prev_qs = base_queryset(request, prev_from, prev_to)

        def kpi(queryset):
            agg = queryset.aggregate(
                orders=Count("id"),
                revenue=Sum(F("total"), filter=~Q(status=Order.Status.CANCELLED)),
                cancelled=Count("id", filter=Q(status=Order.Status.CANCELLED)),
            )
            orders = agg["orders"] or 0
            revenue = agg["revenue"] or Decimal(0)
            cancelled = agg["cancelled"] or 0
            paid_orders = orders - cancelled
            return {
                "orders": orders,
                "revenue": float(revenue),
                "avg_check": round(float(revenue / paid_orders), 2) if paid_orders else 0.0,
                "cancelled": cancelled,
                "cancel_rate": round(cancelled / orders * 100, 1) if orders else 0.0,
            }

        current, previous = kpi(qs), kpi(prev_qs)

        # Спарклайны: дневные серии по текущему периоду
        daily = (
            qs.annotate(d=TruncDate("created_at", tzinfo=TZ))
            .values("d")
            .annotate(
                revenue=Sum(F("total"), filter=~Q(status=Order.Status.CANCELLED)),
                orders=Count("id"),
            )
            .order_by("d")
        )
        by_day = {row["d"]: row for row in daily if row["d"]}
        spark_labels, spark_revenue, spark_orders = [], [], []
        for d in daterange(dt_from.date(), dt_to.date()):
            row = by_day.get(d)
            spark_labels.append(d.isoformat())
            spark_revenue.append(float(row["revenue"]) if row and row["revenue"] else 0.0)
            spark_orders.append(row["orders"] if row else 0)

        return Response(
            {
                "period": {"from": dt_from.date().isoformat(), "to": dt_to.date().isoformat()},
                "current": current,
                "previous": previous,
                "deltas": {
                    "revenue": pct_change(current["revenue"], previous["revenue"]),
                    "orders": pct_change(current["orders"], previous["orders"]),
                    "avg_check": pct_change(current["avg_check"], previous["avg_check"]),
                    "cancel_rate": pct_change(current["cancel_rate"], previous["cancel_rate"]),
                },
                "spark": {"labels": spark_labels, "revenue": spark_revenue, "orders": spark_orders},
            }
        )


# --------------------------------------------------------------------------- #
#  Временная шкала (линейный график / столбцы)                                 #
# --------------------------------------------------------------------------- #
class TimelineStatsView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Статистика"],
        summary="Временная шкала (динамика продаж)",
        description=(
            "Серии «выручка / заказы / средний чек» с агрегацией по дням, неделям или "
            "месяцам. Пустые периоды заполняются нулями — для линейного графика на canvas."
        ),
        parameters=STATS_PARAMS + [
            OpenApiParameter("interval", OpenApiTypes.STR,
                             description="Интервал агрегации: day (по умолчанию), week, month."),
        ],
        responses=TimelineResponseSchema,
    )
    def get(self, request):
        dt_from, dt_to = parse_range(request)
        interval = request.query_params.get("interval", "day")
        trunc = VALID_INTERVALS.get(interval, TruncDate)

        qs = base_queryset(request, dt_from, dt_to)
        rows = (
            qs.annotate(p=trunc("created_at", tzinfo=TZ))
            .values("p")
            .annotate(
                revenue=Sum(F("total"), filter=~Q(status=Order.Status.CANCELLED)),
                orders=Count("id"),
                cancelled=Count("id", filter=Q(status=Order.Status.CANCELLED)),
            )
            .order_by("p")
        )
        # TruncDate возвращает date, TruncWeek/TruncMonth — datetime: приводим всё к date
        by_period = {}
        for row in rows:
            if row["p"]:
                key = row["p"].date() if isinstance(row["p"], datetime) else row["p"]
                by_period[key] = row

        # Полная сетка периодов, чтобы не было «дыр» на графике
        if interval == "month":
            buckets = list(monthrange(dt_from.date(), dt_to.date()))
        elif interval == "week":
            monday = dt_from.date() - timedelta(days=dt_from.date().weekday())
            buckets = []
            while monday <= dt_to.date():
                buckets.append(monday)
                monday += timedelta(days=7)
        else:
            buckets = list(daterange(dt_from.date(), dt_to.date()))

        data = []
        for b in buckets:
            row = by_period.get(b)
            revenue = float(row["revenue"]) if row and row["revenue"] else 0.0
            orders = row["orders"] if row else 0
            data.append(
                {
                    "period": b.isoformat(),
                    "revenue": revenue,
                    "orders": orders,
                    "avg_check": round(revenue / orders, 2) if orders else 0.0,
                }
            )
        return Response({"interval": interval, "data": data})


# --------------------------------------------------------------------------- #
#  Распределение по статусам (донат)                                           #
# --------------------------------------------------------------------------- #
class ByStatusStatsView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Статистика"],
        summary="Распределение заказов по статусам",
        description="Для кольцевой диаграммы: количество и выручка по каждому статусу (у отменённых выручка = 0).",
        parameters=STATS_PARAMS,
        responses=ByStatusResponseSchema,
    )
    def get(self, request):
        dt_from, dt_to = parse_range(request)
        qs = base_queryset(request, dt_from, dt_to)
        rows = (
            qs.values("status")
            .annotate(count=Count("id"), revenue=Sum(F("total")))
            .order_by("-count")
        )
        data = []
        for row in rows:
            revenue = float(row["revenue"] or 0)
            if row["status"] == Order.Status.CANCELLED:
                revenue = 0.0
            data.append(
                {
                    "status": row["status"],
                    "label": STATUS_LABELS.get(row["status"], row["status"]),
                    "count": row["count"],
                    "revenue": revenue,
                }
            )
        return Response({"data": data})


# --------------------------------------------------------------------------- #
#  Распределение по категориям (столбчатый график)                             #
# --------------------------------------------------------------------------- #
class ByCategoryStatsView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Статистика"],
        summary="Распределение продаж по категориям",
        description="Выручка, число заказов и количество проданных товаров по категориям (без отменённых заказов).",
        parameters=STATS_PARAMS,
        responses=ByCategoryResponseSchema,
    )
    def get(self, request):
        dt_from, dt_to = parse_range(request)
        qs = base_queryset(request, dt_from, dt_to)
        rows = (
            items_queryset(qs)
            .values("product__category__id", "product__category__name")
            .annotate(
                revenue=Sum(F("quantity") * F("unit_price"), output_field=DecimalField(max_digits=14, decimal_places=2)),
                orders=Count("order", distinct=True),
                quantity=Sum("quantity", output_field=IntegerField()),
            )
            .order_by("-revenue")
        )
        data = [
            {
                "category_id": r["product__category__id"],
                "category": r["product__category__name"],
                "revenue": float(r["revenue"] or 0),
                "orders": r["orders"],
                "quantity": r["quantity"] or 0,
            }
            for r in rows
        ]
        return Response({"data": data})


# --------------------------------------------------------------------------- #
#  Топ товаров (горизонтальные бары)                                           #
# --------------------------------------------------------------------------- #
class TopProductsStatsView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Статистика"],
        summary="Топ товаров по выручке",
        description="Для горизонтального бар-чарта (без отменённых заказов).",
        parameters=STATS_PARAMS + [
            OpenApiParameter("limit", OpenApiTypes.INT,
                             description="Размер топа: по умолчанию 8, максимум 25."),
        ],
        responses=TopProductsResponseSchema,
    )
    def get(self, request):
        dt_from, dt_to = parse_range(request)
        limit = min(int(request.query_params.get("limit", 8) or 8), 25)
        qs = base_queryset(request, dt_from, dt_to)
        rows = (
            items_queryset(qs)
            .values("product__id", "product__name", "product__sku", "product__category__name")
            .annotate(
                revenue=Sum(F("quantity") * F("unit_price"), output_field=DecimalField(max_digits=14, decimal_places=2)),
                quantity=Sum("quantity", output_field=IntegerField()),
                orders=Count("order", distinct=True),
            )
            .order_by("-revenue")[:limit]
        )
        data = [
            {
                "id": r["product__id"],
                "name": r["product__name"],
                "sku": r["product__sku"],
                "category": r["product__category__name"],
                "revenue": float(r["revenue"] or 0),
                "quantity": r["quantity"] or 0,
                "orders": r["orders"],
            }
            for r in rows
        ]
        return Response({"data": data})


# --------------------------------------------------------------------------- #
#  Активность по дням недели и часам (тепловая карта)                          #
# --------------------------------------------------------------------------- #
class HourlyStatsView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["Статистика"],
        summary="Активность: день недели × час",
        description="Матрица 7×24 с количеством заказов (время Europe/Moscow) — для тепловой карты.",
        parameters=STATS_PARAMS,
        responses=HourlyResponseSchema,
    )
    def get(self, request):
        dt_from, dt_to = parse_range(request)
        qs = base_queryset(request, dt_from, dt_to)
        rows = (
            qs.annotate(dow=ExtractIsoWeekDay("created_at", tzinfo=TZ), hour=ExtractHour("created_at", tzinfo=TZ))
            .values("dow", "hour")
            .annotate(count=Count("id"))
        )
        matrix = [[0] * 24 for _ in range(7)]
        for r in rows:
            if r["dow"] and r["hour"] is not None:
                matrix[r["dow"] - 1][r["hour"]] = r["count"]
        return Response({"matrix": matrix, "max": max((max(row) for row in matrix), default=0)})
