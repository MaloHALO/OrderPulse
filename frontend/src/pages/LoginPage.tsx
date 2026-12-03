import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { fieldErrors } from "../lib/errors";
import { daysAgo, fmtPeriod, toDateInput } from "../lib/format";
import { AreaChart } from "../charts/AreaChart";
import { fmtMoneyShort } from "../lib/format";

/** Декоративный график для hero-панели страницы входа. */
export function AuthHeroChart() {
  const { labels, values } = useMemo(() => {
    const labels: string[] = [];
    const values: number[] = [];
    for (let i = 29; i >= 0; i--) {
      labels.push(fmtPeriod(toDateInput(daysAgo(i)), "day"));
      values.push(
        Math.round(
          180000 +
            Math.sin(i / 2.1) * 52000 +
            Math.cos(i / 4.7) * 31000 +
            (29 - i) * 4200,
        ),
      );
    }
    return { labels, values };
  }, []);

  return (
    <AreaChart
      labels={labels}
      series={[{ name: "Выручка", color: "#6d8bff", values }]}
      yFormat={fmtMoneyShort}
      height={130}
      showLegend={false}
    />
  );
}

export function AuthHero() {
  return (
    <div className="auth-hero">
      <div className="auth-hero__logo">
        <div className="sidebar__logo-mark">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path
              d="M4 17l5-6 4 3 7-9"
              stroke="white"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        OrderPulse
      </div>

      <div className="auth-hero__content">
        <h2 className="auth-hero__title">
          Статистика заказов интернет-магазина — <em>наглядно и в реальном времени</em>
        </h2>
        <p className="auth-hero__text">
          SPA-приложение с графиками на canvas: динамика выручки и заказов,
          распределение по статусам и категориям, тепловая карта активности
          покупателей и топ товаров. Все диаграммы рисуются через Canvas 2D API
          с плавной анимацией и интерактивными тултипами.
        </p>
      </div>

      <div className="auth-hero__chart">
        <div className="auth-hero__chart-caption">
          <span>Выручка за 30 дней</span>
          <span>демо-данные</span>
        </div>
        <AuthHeroChart />
      </div>
    </div>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setLoading(true);
    try {
      await login(username.trim(), password);
      navigate("/", { replace: true });
    } catch (err) {
      setErrors(fieldErrors(err));
    } finally {
      setLoading(false);
    }
  };

  const fill = (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
    setErrors({});
  };

  return (
    <div className="auth-page">
      <AuthHero />
      <div className="auth-form-side">
        <div className="auth-form-card">
          <h1>Вход в систему</h1>
          <p className="subtitle">Введите учётные данные, чтобы открыть дашборд</p>

          <form onSubmit={submit} noValidate>
            {errors.detail && <div className="form-error">{errors.detail}</div>}
            {errors.non_field_errors && <div className="form-error">{errors.non_field_errors}</div>}

            <label className="field">
              <span className="field__label">Логин</span>
              <input
                className={`input${errors.username ? " is-invalid" : ""}`}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                autoComplete="username"
                autoFocus
                required
              />
              {errors.username && <span className="field__error">{errors.username}</span>}
            </label>

            <label className="field">
              <span className="field__label">Пароль</span>
              <input
                className={`input${errors.password ? " is-invalid" : ""}`}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                required
              />
              {errors.password && <span className="field__error">{errors.password}</span>}
            </label>

            <button className="btn btn--primary" type="submit" disabled={loading}>
              {loading ? <span className="spinner" style={{ width: 16, height: 16 }} /> : null}
              {loading ? "Входим…" : "Войти"}
            </button>
          </form>

          <div className="demo-card">
            <div className="demo-card__title">Демо-доступы</div>
            <div className="demo-card__row">
              <span className="demo-card__creds">
                Администратор: <b>admin</b> / <b>admin123</b>
              </span>
              <button className="btn btn--sm" type="button" onClick={() => fill("admin", "admin123")}>
                Войти
              </button>
            </div>
            <div className="demo-card__row">
              <span className="demo-card__creds">
                Менеджер: <b>manager</b> / <b>manager123</b>
              </span>
              <button className="btn btn--sm" type="button" onClick={() => fill("manager", "manager123")}>
                Войти
              </button>
            </div>
          </div>

          <p className="auth-switch">
            Нет аккаунта? <a href="/register">Зарегистрироваться</a>
          </p>
        </div>
      </div>
    </div>
  );
}
