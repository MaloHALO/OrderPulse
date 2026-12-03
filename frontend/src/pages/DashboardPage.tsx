import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { fmtDateHuman, fmtMoney, fmtMoneyShort, fmtNum, fmtPeriod } from "../lib/format";
import { PALETTE, STATUS_COLORS } from "../charts/engine";
import { AreaChart } from "../charts/AreaChart";
import { BarChart } from "../charts/BarChart";
import { DonutChart } from "../charts/DonutChart";
import { HBarChart } from "../charts/HBarChart";
import { Card } from "../components/Card";
import { DateRangeBar, usePeriod } from "../components/DateRangeBar";
import { KpiCard } from "../components/KpiCard";
import { StatusBadge } from "../components/StatusBadge";
import {
  IconBox,
  IconCart,
  IconClock,
  IconRub,
} from "../components/Icons";

type Metric = "revenue" | "orders" | "both";

export function DashboardPage() {
  const period = usePeriod("30d");
  const [category, setCategory] = useState<number | "all">("all");
  const [metric, setMetric] = useState<Metric>("revenue");

  const filters = useMemo(
    () => ({ date_from: period.from, date_to: period.to, category }),
    [period.from, period.to, category],
  );

  const catsQ = useQuery({ queryKey: ["categories"], queryFn: api.categories });
  const summaryQ = useQuery({ queryKey: ["summary", filters], queryFn: () => api.summary(filters) });
  const timelineQ = useQuery({
    queryKey: ["timeline", filters, period.interval],
    queryFn: () => api.timeline({ ...filters, interval: period.interval }),
  });
  const statusQ = useQuery({ queryKey: ["by-status", filters], queryFn: () => api.byStatus(filters) });
  const catQ = useQuery({ queryKey: ["by-category", filters], queryFn: () => api.byCategory(filters) });
  const topQ = useQuery({
    queryKey: ["top-products", filters],
    queryFn: () => api.topProducts({ ...filters, limit: 6 }),
  });
  const recentQ = useQuery({
    queryKey: ["orders", "recent", filters],
    queryFn: () => api.orders({ page: 1, ...filters }),
  });

  const s = summaryQ.data;
  const loading = summaryQ.isLoading;

  // спарклайн среднего чека считаем из дневных серий
  const avgSpark = useMemo(() => {
    if (!s) return undefined;
    return s.spark.revenue.map((r, i) => (s.spark.orders[i] > 0 ? r / s.spark.orders[i] : 0));
  }, [s]);

  const timeline = timelineQ.data?.data ?? [];
  const labels = timeline.map((t) => fmtPeriod(t.period, period.interval));

  const series = useMemo(() => {
    const revenue = { name: "Выручка", color: "#6d8bff", values: timeline.map((t) => t.revenue) };
    const orders = {
      name: "Заказы",
      color: "#22d3ee",
      values: timeline.map((t) => t.orders),
      axis: "right" as const,
      line: true,
    };
    if (metric === "revenue") return [revenue];
    if (metric === "orders") return [{ ...orders, axis: "left" as const, line: false }];
    return [revenue, orders];
  }, [timeline, metric]);

  return (
    <main className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Дашборд</h1>
          <div className="page__subtitle">
            Ключевые показатели интернет-магазина за выбранный период
          </div>
        </div>
      </div>

      <DateRangeBar
        state={period}
        showInterval={false}
        category={{
          value: category,
          options: (catsQ.data ?? []).map((c) => ({ id: c.id, name: c.name })),
          onChange: setCategory,
        }}
      />

      {/* KPI */}
      <div className="kpi-grid">
        <KpiCard
          label="Выручка"
          value={fmtMoney(s?.current.revenue ?? 0)}
          delta={s?.deltas.revenue}
          icon={<IconRub size={19} />}
          color="#6d8bff"
          colorSoft="rgba(109,139,255,0.14)"
          spark={s?.spark.revenue}
          loading={loading}
        />
        <KpiCard
          label="Заказы"
          value={fmtNum(s?.current.orders ?? 0)}
          delta={s?.deltas.orders}
          icon={<IconCart size={19} />}
          color="#22d3ee"
          colorSoft="rgba(34,211,238,0.14)"
          spark={s?.spark.orders}
          loading={loading}
        />
        <KpiCard
          label="Средний чек"
          value={fmtMoney(s?.current.avg_check ?? 0)}
          delta={s?.deltas.avg_check}
          icon={<IconBox size={19} />}
          color="#a78bfa"
          colorSoft="rgba(167,139,250,0.14)"
          spark={avgSpark}
          loading={loading}
        />
        <KpiCard
          label="Доля отмен"
          value={`${(s?.current.cancel_rate ?? 0).toFixed(1).replace(".", ",")} %`}
          delta={s?.deltas.cancel_rate}
          invertDelta
          icon={<IconClock size={19} />}
          color="#fb7185"
          colorSoft="rgba(251,113,133,0.14)"
          loading={loading}
        />
      </div>

      {/* динамика + статусы */}
      <div className="grid-main">
        <Card
          title="Динамика продаж"
          sub={`Агрегация: ${
            period.interval === "day" ? "по дням" : period.interval === "week" ? "по неделям" : "по месяцам"
          }`}
          actions={
            <div className="segmented">
              {(
                [
                  ["revenue", "Выручка"],
                  ["orders", "Заказы"],
                  ["both", "Оба"],
                ] as [Metric, string][]
              ).map(([id, label]) => (
                <button key={id} className={metric === id ? "is-active" : ""} onClick={() => setMetric(id)}>
                  {label}
                </button>
              ))}
            </div>
          }
        >
          {timelineQ.isLoading ? (
            <div className="skeleton" style={{ height: 300 }} />
          ) : (
            <AreaChart
              labels={labels}
              series={series}
              yFormat={metric === "orders" ? fmtNum : fmtMoneyShort}
              y2Format={fmtNum}
              height={300}
            />
          )}
        </Card>

        <Card title="Статусы заказов" sub="Распределение количества за период">
          {statusQ.isLoading ? (
            <div className="skeleton" style={{ height: 260 }} />
          ) : (
            <DonutChart
              slices={(statusQ.data?.data ?? []).map((x) => ({
                label: x.label,
                value: x.count,
                color: STATUS_COLORS[x.status] ?? "#888",
              }))}
              centerTitle="Заказов"
              valueFormat={fmtNum}
              height={250}
            />
          )}
        </Card>
      </div>

      {/* категории + топ товаров */}
      <div className="grid-2">
        <Card title="Выручка по категориям" sub="Без учёта отменённых заказов">
          {catQ.isLoading ? (
            <div className="skeleton" style={{ height: 280 }} />
          ) : (
            <BarChart
              labels={(catQ.data?.data ?? []).map((c) => c.category)}
              values={(catQ.data?.data ?? []).map((c) => c.revenue)}
              colors={PALETTE}
              yFormat={fmtMoneyShort}
              height={280}
              tooltipSub={(i) => {
                const c = catQ.data?.data[i];
                return c ? `${fmtNum(c.orders)} заказов · ${fmtNum(c.quantity)} шт.` : "";
              }}
            />
          )}
        </Card>

        <Card title="Топ товаров" sub="По выручке за период">
          {topQ.isLoading ? (
            <div className="skeleton" style={{ height: 280 }} />
          ) : (
            <HBarChart
              items={(topQ.data?.data ?? []).map((p, i) => ({
                label: p.name,
                sub: `${p.category} · ${fmtNum(p.quantity)} шт.`,
                value: p.revenue,
                color: PALETTE[i % PALETTE.length],
              }))}
              valueFormat={fmtMoneyShort}
            />
          )}
        </Card>
      </div>

      {/* последние заказы */}
      <Card
        title="Последние заказы"
        actions={
          <Link to="/orders" className="btn btn--sm">
            Все заказы
          </Link>
        }
        bodyClassName="no-pad"
      >
        {recentQ.isLoading ? (
          <div className="loading-row">
            <span className="spinner" /> Загрузка заказов…
          </div>
        ) : (recentQ.data?.results.length ?? 0) === 0 ? (
          <div className="empty-state">Заказов за период не найдено</div>
        ) : (
          <div className="recent-orders">
            {(recentQ.data?.results ?? []).slice(0, 6).map((o) => (
              <Link to="/orders" className="recent-orders__row" key={o.id} style={{ color: "inherit" }}>
                <span className="recent-orders__num">{o.number}</span>
                <StatusBadge status={o.status} />
                <span className="recent-orders__customer">{o.customer_name}</span>
                <span className="recent-orders__date">{fmtDateHuman(o.created_at)}</span>
                <span className="recent-orders__total">{fmtMoney(Number(o.total))}</span>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </main>
  );
}
