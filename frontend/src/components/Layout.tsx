import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { useTheme } from "../theme/ThemeContext";
import {
  IconAnalytics,
  IconDashboard,
  IconLogout,
  IconMenu,
  IconMoon,
  IconOrders,
  IconSun,
  IconX,
} from "./Icons";

const NAV = [
  { to: "/", label: "Дашборд", icon: IconDashboard, end: true },
  { to: "/analytics", label: "Аналитика", icon: IconAnalytics, end: false },
  { to: "/orders", label: "Заказы", icon: IconOrders, end: false },
];

export function Layout() {
  const { user, isAdmin, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const displayName =
    user && (user.first_name || user.last_name)
      ? `${user.first_name} ${user.last_name}`.trim()
      : user?.username ?? "";
  const initials = displayName
    .split(" ")
    .map((w) => w[0]?.toUpperCase() ?? "")
    .slice(0, 2)
    .join("");

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="app-shell">
      <div
        className={`sidebar-overlay${menuOpen ? " is-open" : ""}`}
        onClick={() => setMenuOpen(false)}
      />
      <aside className={`sidebar${menuOpen ? " is-open" : ""}`}>
        <div className="sidebar__logo">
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
          <div>
            <div className="sidebar__logo-text">
              Order<em>Pulse</em>
            </div>
            <div className="sidebar__logo-sub">аналитика заказов</div>
          </div>
          <button
            className="btn btn--ghost btn--icon"
            style={{ marginLeft: "auto" }}
            onClick={() => setMenuOpen(false)}
            aria-label="Закрыть меню"
          >
            <IconX size={18} />
          </button>
        </div>

        <nav className="nav">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `nav__item${isActive ? " is-active" : ""}`}
              onClick={() => setMenuOpen(false)}
            >
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar__spacer" />

        <div className="sidebar__footer">
          <div className="userchip">
            <div className="userchip__avatar">{initials || <span>?</span>}</div>
            <div className="userchip__info">
              <div className="userchip__name">{displayName}</div>
              <div className="userchip__role">
                {isAdmin ? "Администратор" : "Пользователь"}
              </div>
            </div>
          </div>
          <button className="btn btn--ghost" onClick={handleLogout}>
            <IconLogout size={16} />
            Выйти
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button
            className="btn btn--ghost btn--icon burger"
            onClick={() => setMenuOpen(true)}
            aria-label="Открыть меню"
          >
            <IconMenu size={20} />
          </button>
          <div className="topbar__spacer" />
          <button
            className="btn btn--ghost btn--icon"
            onClick={toggle}
            aria-label="Переключить тему"
            title={theme === "dark" ? "Светлая тема" : "Тёмная тема"}
          >
            {theme === "dark" ? <IconSun size={18} /> : <IconMoon size={18} />}
          </button>
        </header>
        <Outlet />
      </div>
    </div>
  );
}
