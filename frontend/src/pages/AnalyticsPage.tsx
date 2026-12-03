import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { fmtMoney, fmtMoneyShort, fmtNum, fmtPeriod } from "../lib/format";
import { PALETTE } from "../charts/engine";
import { AreaChart } from "../charts/AreaChart";
import { HBarChart } from "../charts/HBarChart";
import { HeatmapChart } from "../charts/HeatmapChart";
import { Card } from "../components/Card";
import { DateRangeBar, usePeriod } from "../components/DateRangeBar";

type Metric = "revenue" | "orders" | "avg";

export function AnalyticsPage() {
  const period = usePeriod("90d");
  const [category, setCategory] = useState<number | "all">("all");
  const [metric, setMetric] = useState<Metric>("revenue");

  const filters = useMemo(
    () => ({ date_from: period.from, date_to: period.to, category }),
    [period.from, period.to, category],
  );

  const catsQ = useQuery({ queryKey: ["categories"], queryFn: api.categories });
  const timelineQ = useQuery({
    queryKey: ["timeline", filters, period.interval],
    queryFn: () => api.timeline({ ...filters, interval: period.interval }),
  });
  const hourlyQ = useQuery({ queryKey: ["hourly", filters], queryFn: () => api.hourly(filters) });
  const topQ = useQuery({
    queryKey: ["top-products", filters, 10],
    queryFn: () => api.topProducts({ ...filters, limit: 10 }),
  });
  const catQ = useQuery({ queryKey: ["by-category", filters], queryFn: () => api.byCategory(filters) });

  const timeline = timelineQ.data?.data ?? [];
  const labels = timeline.map((t) => fmtPeriod(t.period, period.interval));

  const series = useMemo(() => {
    if (metric === "revenue")
      return [{ name: "Выручка", color: "#6d8bff", values: timeline.map((t) => t.revenue) }];
    if (metric === "orders")
      return [{ name: "Заказы", color: "#22d3ee", values: timeline.map((t) => t.orders) }];
    return [{ name: "Средний чек", color: "#a78bfa", values: timeline.map((t) => t.avg_check) }];
  }, [timeline, metric]);

  const yFormat = metric === "orders" ? fmtNum : metric === "avg" ? fmtMoneyShort : fmtMoneyShort;

  const catData = catQ.data?.data ?? [];
  const catTotal = catData.reduce((s, c) => s + c.revenue, 0) || 1;

  return (
    <main className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Аналитика</h1>
          <div className="page__subtitle">
            Углублённый анализ продаж: тренды, активность покупателей, категории и товары
          </div>
        </div>
      </div>

      <DateRangeBar
        state={period}
        category={{
          value: category,
          options: (catsQ.data ?? []).map((c) => ({ id: c.id, name: c.name })),
          onChange: setCategory,
        }}
      />

      <Card
        title="Динамика показателей"
        sub={`${timeline.length} точек · агрегация: ${
          period.interval === "day" ? "по дням" : period.interval === "week" ? "по неделям" : "по месяцам"
        }`}
        actions={
          <div className="segmented">
            {(
              [
                ["revenue", "Выручка"],
                ["orders", "Заказы"],
                ["avg", "Средний чек"],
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
          <div className="skeleton" style={{ height: 340 }} />
        ) : (
          <AreaChart labels={labels} series={series} yFormat={yFormat} height={340} />
        )}
      </Card>

      <div className="grid-analytics" style={{ marginTop: 16 }}>
        <Card
          title="Активность покупателей"
          sub="Заказы по дням недели и часам (московское время)"
        >
          {hourlyQ.isLoading ? (
            <div className="skeleton" style={{ height: 240 }} />
          ) : (
            <HeatmapChart matrix={hourlyQ.data?.matrix ?? []} height={240} />
          )}
        </Card>

        <Card title="Топ-10 товаров" sub="По выручке, без учёта отменённых заказов">
          {topQ.isLoading ? (
            <div className="skeleton" style={{ height: 240 }} />
          ) : (
            <HBarChart
              items={(topQ.data?.data ?? []).map((p, i) => ({
                label: p.name,
                sub: `${p.category} · ${fmtNum(p.orders)} заказов`,
                value: p.revenue,
                color: PALETTE[i % PALETTE.length],
              }))}
              valueFormat={fmtMoneyShort}
              rowHeight={34}
            />
          )}
        </Card>
      </div>

      <Card title="Категории" sub="Структура продаж за период">
        {catQ.isLoading ? (
          <div className="skeleton" style={{ height: 200 }} />
        ) : catData.length === 0 ? (
          <div className="empty-state">Нет данных за выбранный период</div>
        ) : (
          <div className="table-wrap">
            <table className="cat-table">
              <thead>
                <tr>
                  <th>Категория</th>
                  <th style={{ width: "26%" }}>Доля выручки</th>
                  <th className="right">Выручка</th>
                  <th className="right">Заказов</th>
                  <th className="right">Товаров, шт.</th>
                </tr>
              </thead>
              <tbody>
                {catData.map((c, i) => (
                  <tr key={c.category_id}>
                    <td>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                        <span
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: 3,
                            background: PALETTE[i % PALETTE.length],
                            display: "inline-block",
                          }}
                        />
                        <b>{c.category}</b>
                      </span>
                    </td>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <div className="share-bar" style={{ flex: 1 }}>
                          <div
                            className="share-bar__fill"
                            style={{ width: `${(c.revenue / catTotal) * 100}%` }}
                          />
                        </div>
                        <span className="num" style={{ width: 52, textAlign: "right", color: "var(--muted)", fontSize: 12 }}>
                          {((c.revenue / catTotal) * 100).toFixed(1).replace(".", ",")}%
                        </span>
                      </div>
                    </td>
                    <td className="right" style={{ fontWeight: 700 }}>{fmtMoney(c.revenue)}</td>
                    <td className="right">{fmtNum(c.orders)}</td>
                    <td className="right">{fmtNum(c.quantity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </main>
  );
}
