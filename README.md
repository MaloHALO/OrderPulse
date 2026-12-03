# OrderPulse — SPA построения графиков статистики заказов интернет-магазина

Курсовой проект (тема №9): веб-приложение (SPA) для визуализации статистики
заказов интернет-магазина. **Все графики рисуются вручную через Canvas 2D API**
(без сторонних chart-библиотек): линии с градиентными областями, столбчатые и
кольцевые диаграммы, горизонтальные бар-чарты, тепловая карта активности,
спарклайны — с анимацией появления, hover-тултипами и поддержкой
тёмной/светлой темы.

## Стек

| Слой      | Технологии                                                        |
|-----------|-------------------------------------------------------------------|
| Клиент    | React 18, TypeScript (strict), Vite, React Router, TanStack Query |
| Графики   | собственный движок на Canvas 2D API (retina/DPR, rAF-анимации)    |
| Сервер    | Django 5, Django REST Framework, Token-аутентификация             |
| База      | SQLite (демо-данные — 1900+ заказов за 2 года)                    |

## Роли

- **Гость** — видит только страницу входа/регистрации.
- **Пользователь** (менеджер) — дашборд, аналитика, просмотр заказов.
- **Администратор** — всё выше + создание/редактирование/удаление заказов (CRUD).

Демо-доступы: `admin / admin123` (администратор), `manager / manager123` (пользователь).

## Запуск локально

### 1. Бэкенд (Django)

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python manage.py migrate
.venv/bin/python manage.py seed_data      # демо-данные (~1900 заказов за 2 года)
.venv/bin/python manage.py runserver 0.0.0.0:8000
```

### 2. Фронтенд (React + Vite)

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173, /api проксируется на :8000
```

Продакшен-сборка клиента: `npm run build` (артефакты в `frontend/dist`).


## Структура

```
backend/
  config/          # настройки Django, маршруты
  accounts/        # пользователь с ролью, регистрация/вход (DRF Token)
  orders/          # модели (Category, Product, Order, OrderItem),
                   # CRUD-API, модуль статистики stats.py,
                   # management/commands/seed_data.py — генератор демо-данных
frontend/
  src/charts/      # canvas-движок (engine.ts) + 6 типов графиков
  src/components/  # Layout, KPI, таблицы, модалки, фильтры
  src/pages/       # Login, Register, Dashboard, Analytics, Orders
  src/lib/         # API-клиент, типы, форматирование (ru-RU)
```
