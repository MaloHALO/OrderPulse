import type { ReactNode } from "react";
import { Sparkline } from "../charts/Sparkline";
import { fmtPct } from "../lib/format";
import { IconArrowDown, IconArrowUp } from "./Icons";

interface KpiCardProps {
  label: string;
  value: string;
  /** изменение к прошлому периоду, % */
  delta?: number | null;
  /** для метрик вроде «доля отмен» рост — это плохо */
  invertDelta?: boolean;
  icon: ReactNode;
  color: string;
  colorSoft: string;
  spark?: number[];
  loading?: boolean;
}

/** KPI-карточка: значение, дельта к прошлому периоду и canvas-спарклайн. */
export function KpiCard({
  label,
  value,
  delta,
  invertDelta = false,
  icon,
  color,
  colorSoft,
  spark,
  loading = false,
}: KpiCardProps) {
  const good = delta !== null && delta !== undefined && (invertDelta ? delta < 0 : delta > 0);
  const bad = delta !== null && delta !== undefined && (invertDelta ? delta > 0 : delta < 0);
  const deltaClass = delta === null || delta === undefined || delta === 0 ? "is-flat" : good ? "is-up" : bad ? "is-down" : "is-flat";

  return (
    <div className="card kpi">
      <div className="kpi__top">
        <div className="kpi__icon" style={{ color, background: colorSoft }}>
          {icon}
        </div>
        <div className="kpi__label">{label}</div>
      </div>
      {loading ? (
        <div className="skeleton" style={{ height: 34, width: "70%", margin: "10px 0 24px" }} />
      ) : (
        <>
          <div className="kpi__value">{value}</div>
          <span className={`kpi__delta ${deltaClass}`}>
            {delta !== null && delta !== undefined && delta !== 0 &&
              (delta > 0 ? <IconArrowUp size={12} /> : <IconArrowDown size={12} />)}
            {fmtPct(delta ?? null)} <span style={{ fontWeight: 500, opacity: 0.75 }}>к пред. периоду</span>
          </span>
        </>
      )}
      {spark && spark.length > 1 && (
        <div className="kpi__spark">
          <Sparkline values={spark} color={color} height={44} />
        </div>
      )}
    </div>
  );
}
