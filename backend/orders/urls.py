from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import stats, views

router = DefaultRouter()
router.register("orders", views.OrderViewSet, basename="order")
router.register("categories", views.CategoryViewSet, basename="category")
router.register("products", views.ProductViewSet, basename="product")

urlpatterns = [
    path("", include(router.urls)),
    # статистика для графиков
    path("stats/summary/", stats.SummaryStatsView.as_view(), name="stats-summary"),
    path("stats/timeline/", stats.TimelineStatsView.as_view(), name="stats-timeline"),
    path("stats/by-status/", stats.ByStatusStatsView.as_view(), name="stats-by-status"),
    path("stats/by-category/", stats.ByCategoryStatsView.as_view(), name="stats-by-category"),
    path("stats/top-products/", stats.TopProductsStatsView.as_view(), name="stats-top-products"),
    path("stats/hourly/", stats.HourlyStatsView.as_view(), name="stats-hourly"),
]
