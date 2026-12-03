"""
Генерация демо-данных интернет-магазина:
  python manage.py seed_data [--days 730]

Строит ~2 года заказов с трендом роста, недельной сезонностью,
promo-всплесками (Новый год, «11.11», Чёрная пятница) и реалистичным
распределением статусов по «возрасту» заказа.
"""
import random
from datetime import datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from accounts.models import User
from orders.models import Category, Order, OrderItem, Product

TZ = ZoneInfo(settings.TIME_ZONE)

CATEGORIES = {
    "Электроника": [
        ("Смартфон Nova X12", 34990), ("Ноутбук Vega Pro 14", 79990),
        ("Наушники AirBeat 3", 8990), ("Фитнес-браслет Pulse Mini", 3490),
        ("Портативная колонка BassGo", 4990), ("Электронная книга LiteRead 7", 12990),
    ],
    "Одежда": [
        ("Футболка Basic White", 1290), ("Худи Oversize Gray", 3490),
        ("Джинсы Classic Blue", 4290), ("Куртка-ветровка Storm", 6990),
        ("Платье летнее Flora", 3990),
    ],
    "Дом и сад": [
        ("Кофеварка AromaPress", 7490), ("Робот-пылесос CleanMate", 19990),
        ("Набор кастрюль SteelPro", 5490), ("Увлажнитель воздуха MistAir", 4290),
        ("Настольная лампа LoftLight", 2790),
    ],
    "Спорт": [
        ("Коврик для йоги Balance", 1990), ("Гантели разборные 2×10 кг", 5990),
        ("Велотренажёр SpinRider", 24990), ("Кроссовки RunFlex", 6490),
    ],
    "Красота": [
        ("Фен StylePro Ionic", 4990), ("Электробритва SharpEdge", 5990),
        ("Парфюмерная вода Amber Night", 7290), ("Набор уходовой косметики GlowKit", 3290),
    ],
    "Игрушки": [
        ("Конструктор City Master 500", 2990), ("Радиоуправляемый джип Rally", 3990),
        ("Настольная игра Стратегия", 1790), ("Мягкий мишка Teddy XL", 2290),
    ],
}

FIRST_NAMES_M = ["Александр", "Дмитрий", "Максим", "Сергей", "Андрей", "Алексей", "Артём", "Илья", "Кирилл", "Михаил", "Никита", "Роман", "Егор", "Тимур", "Павел"]
FIRST_NAMES_F = ["Анна", "Мария", "Елена", "Дарья", "Алиса", "София", "Полина", "Ксения", "Екатерина", "Виктория", "Ольга", "Юлия", "Валерия", "Марина", "Татьяна"]
LAST_NAMES = ["Иванов", "Смирнов", "Кузнецов", "Попов", "Васильев", "Петров", "Соколов", "Михайлов", "Новиков", "Фёдоров", "Морозов", "Волков", "Алексеев", "Лебедев", "Семёнов", "Егоров", "Павлов", "Козлов", "Степанов", "Никитин"]

HOUR_WEIGHTS = [
    1, 1, 1, 1, 1, 2, 3, 5, 7, 9, 11, 12,   # ночь/утро
    12, 11, 10, 10, 11, 13, 16, 19, 21, 18, 12, 5,  # день/вечер
]

# Популярность товаров (веса) — хиты продаются чаще
def product_weight(i: int) -> float:
    return max(0.4, 2.2 - i * 0.18) + random.uniform(0, 0.8)


class Command(BaseCommand):
    help = "Наполнить БД демо-данными интернет-магазина"

    def add_arguments(self, parser):
        parser.add_argument("--days", type=int, default=730, help="Глубина истории в днях")
        parser.add_argument("--seed", type=int, default=42)

    @transaction.atomic
    def handle(self, *args, **options):
        random.seed(options["seed"])
        days = options["days"]

        self.stdout.write("Создание пользователей...")
        self._create_users()

        self.stdout.write("Создание каталога...")
        products = self._create_products()
        weights = [product_weight(i) for i in range(len(products))]

        self.stdout.write(f"Генерация заказов за {days} дней...")
        orders, items = self._create_orders(products, weights, days)
        self.stdout.write(self.style.SUCCESS(
            f"Готово: {len(orders)} заказов, {len(items)} позиций."
        ))

    # ------------------------------------------------------------------ #
    def _create_users(self):
        if not User.objects.filter(username="admin").exists():
            User.objects.create_superuser(
                username="admin", email="admin@orderpulse.ru",
                password="admin123", first_name="Админ", last_name="Системы",
                role=User.Role.ADMIN,
            )
        if not User.objects.filter(username="manager").exists():
            User.objects.create_user(
                username="manager", email="manager@orderpulse.ru",
                password="manager123", first_name="Мария", last_name="Менеджерова",
                role=User.Role.USER,
            )

    def _create_products(self):
        products = []
        for cat_name, items in CATEGORIES.items():
            cat, _ = Category.objects.get_or_create(
                name=cat_name, defaults={"slug": cat_name.lower().replace(" ", "-")}
            )
            for idx, (name, price) in enumerate(items):
                sku = f"{cat_name[:2].upper()}-{cat.id:02d}{idx + 1:02d}"
                product, _ = Product.objects.get_or_create(
                    sku=sku,
                    defaults={
                        "name": name,
                        "category": cat,
                        "price": Decimal(price) * (Decimal(1) + Decimal(str(round(random.uniform(-0.08, 0.12), 2)))),
                    },
                )
                products.append(product)
        return products

    def _create_orders(self, products, weights, days):
        today = timezone.localtime(timezone.now()).date()
        start = today - timedelta(days=days - 1)
        seq_by_year = {}
        orders, items = [], []

        # предзагружаем последовательные номера существующих заказов
        for o in Order.objects.all().values_list("number", flat=True):
            try:
                _, year, num = o.split("-")
                seq_by_year[int(year)] = max(seq_by_year.get(int(year), 0), int(num))
            except ValueError:
                continue

        for day_offset in range(days):
            d = start + timedelta(days=day_offset)
            progress = day_offset / max(days - 1, 1)  # 0 → 1 за всю историю

            # базовая интенсивность + рост бизнеса
            base = 1.4 + 3.4 * progress ** 1.35
            # недельная сезонность: пн-пт выше, вс тише
            weekday_factor = [1.15, 1.1, 1.05, 1.05, 1.2, 0.95, 0.75][d.weekday()]
            # promo-всплески
            promo = 1.0
            if d.month == 12 and 15 <= d.day <= 31:
                promo = 1.9
            if d.month == 11 and 20 <= d.day <= 30:
                promo = 1.6
            if d.month == 11 and d.day == 11:
                promo = 2.2
            if d.month == 3 and 5 <= d.day <= 9:
                promo = 1.5
            if d.month == 1 and 3 <= d.day <= 8:
                promo = 0.5  # новогоднее затишье

            lam = base * weekday_factor * promo
            count = max(0, int(random.gauss(lam, lam * 0.35)))

            for _ in range(count):
                hour = random.choices(range(24), weights=HOUR_WEIGHTS)[0]
                minute = random.randint(0, 59)
                created = datetime.combine(d, time(hour, minute), tzinfo=TZ)

                seq_by_year[d.year] = seq_by_year.get(d.year, 0) + 1
                number = f"ORD-{d.year}-{seq_by_year[d.year]:06d}"

                status = self._pick_status((today - d).days)

                first = random.choice(FIRST_NAMES_M + FIRST_NAMES_F)
                last_name = random.choice(LAST_NAMES)
                if first in FIRST_NAMES_F:
                    last_name += "а"
                customer_email = f"{translit(first)}.{translit(last_name)}{random.randint(1, 99)}@{random.choice(['mail.ru', 'gmail.com', 'yandex.ru'])}"

                order = Order(
                    number=number,
                    customer_name=f"{first} {last_name}",
                    customer_email=customer_email,
                    status=status,
                    created_at=created,
                )
                # позиции
                n_items = random.choices([1, 2, 3, 4, 5], weights=[46, 27, 15, 8, 4])[0]
                chosen = random.choices(products, weights=weights, k=n_items)
                total = Decimal(0)
                seen = set()
                for p in chosen:
                    if p.id in seen:
                        continue
                    seen.add(p.id)
                    qty = random.choices([1, 2, 3], weights=[78, 17, 5])[0]
                    # небольшой шум цены во времени (индексация)
                    drift = Decimal(str(round(1 - 0.06 * (1 - progress) + random.uniform(-0.01, 0.01), 3)))
                    unit_price = (p.price * drift).quantize(Decimal("0.01"))
                    items.append(OrderItem(order=order, product=p, quantity=qty, unit_price=unit_price))
                    total += unit_price * qty
                order.total = total
                orders.append(order)

        Order.objects.bulk_create(orders, batch_size=500)
        # Позиции ссылаются на те же объекты Order — pk уже проставлен bulk_create.
        OrderItem.objects.bulk_create(items, batch_size=1000)
        return orders, items

    @staticmethod
    def _pick_status(days_ago: int) -> str:
        """Чем старше заказ — тем больше шансов, что он завершён."""
        if days_ago > 30:
            return random.choices(
                ["completed", "cancelled"], weights=[88, 12]
            )[0]
        if days_ago > 10:
            return random.choices(
                ["completed", "cancelled", "shipped", "paid", "processing", "new"],
                weights=[55, 10, 15, 10, 7, 3],
            )[0]
        if days_ago > 3:
            return random.choices(
                ["completed", "shipped", "paid", "processing", "new", "cancelled"],
                weights=[18, 30, 25, 12, 8, 7],
            )[0]
        return random.choices(
            ["new", "processing", "paid", "shipped", "cancelled", "completed"],
            weights=[34, 28, 16, 8, 12, 2],
        )[0]


TRANSLIT = {
    "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "e",
    "ж": "zh", "з": "z", "и": "i", "й": "y", "к": "k", "л": "l", "м": "m",
    "н": "n", "о": "o", "п": "p", "р": "r", "с": "s", "т": "t", "у": "u",
    "ф": "f", "х": "kh", "ц": "ts", "ч": "ch", "ш": "sh", "щ": "shch",
    "ъ": "", "ы": "y", "ь": "", "э": "e", "ю": "yu", "я": "ya",
}


def translit(text: str) -> str:
    return "".join(TRANSLIT.get(ch, ch) for ch in text.lower())
