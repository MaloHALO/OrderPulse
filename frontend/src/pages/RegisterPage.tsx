import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { fieldErrors } from "../lib/errors";
import { AuthHero } from "./LoginPage";

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    username: "",
    email: "",
    password: "",
    confirm: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (form.password !== form.confirm) local.confirm = "Пароли не совпадают.";
    if (form.password.length < 8) local.password = "Минимум 8 символов.";
    setErrors(local);
    if (Object.keys(local).length > 0) return;

    setLoading(true);
    try {
      await register({
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password,
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
      });
      navigate("/", { replace: true });
    } catch (err) {
      setErrors(fieldErrors(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <AuthHero />
      <div className="auth-form-side">
        <div className="auth-form-card">
          <h1>Регистрация</h1>
          <p className="subtitle">Создайте аккаунт для доступа к аналитике заказов</p>

          <form onSubmit={submit} noValidate>
            {errors.detail && <div className="form-error">{errors.detail}</div>}

            <div className="form-grid">
              <label className="field">
                <span className="field__label">Имя</span>
                <input className="input" value={form.first_name} onChange={set("first_name")} placeholder="Иван" />
              </label>
              <label className="field">
                <span className="field__label">Фамилия</span>
                <input className="input" value={form.last_name} onChange={set("last_name")} placeholder="Петров" />
              </label>
            </div>

            <label className="field">
              <span className="field__label">Логин *</span>
              <input
                className={`input${errors.username ? " is-invalid" : ""}`}
                value={form.username}
                onChange={set("username")}
                placeholder="ivan_p"
                autoComplete="username"
                required
              />
              {errors.username && <span className="field__error">{errors.username}</span>}
            </label>

            <label className="field">
              <span className="field__label">Email *</span>
              <input
                className={`input${errors.email ? " is-invalid" : ""}`}
                type="email"
                value={form.email}
                onChange={set("email")}
                placeholder="ivan@store.ru"
                autoComplete="email"
                required
              />
              {errors.email && <span className="field__error">{errors.email}</span>}
            </label>

            <label className="field">
              <span className="field__label">Пароль *</span>
              <input
                className={`input${errors.password ? " is-invalid" : ""}`}
                type="password"
                value={form.password}
                onChange={set("password")}
                placeholder="Минимум 8 символов"
                autoComplete="new-password"
                required
              />
              {errors.password && <span className="field__error">{errors.password}</span>}
            </label>

            <label className="field">
              <span className="field__label">Повторите пароль *</span>
              <input
                className={`input${errors.confirm ? " is-invalid" : ""}`}
                type="password"
                value={form.confirm}
                onChange={set("confirm")}
                placeholder="••••••••"
                autoComplete="new-password"
                required
              />
              {errors.confirm && <span className="field__error">{errors.confirm}</span>}
            </label>

            <button className="btn btn--primary" type="submit" disabled={loading}>
              {loading && <span className="spinner" style={{ width: 16, height: 16 }} />}
              {loading ? "Создаём аккаунт…" : "Зарегистрироваться"}
            </button>
          </form>

          <p className="auth-switch">
            Уже есть аккаунт? <a href="/login">Войти</a>
          </p>
        </div>
      </div>
    </div>
  );
}
