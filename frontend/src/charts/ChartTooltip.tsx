import type { ReactNode } from "react";

export interface TooltipRow {
  color?: string;
  label: string;
  value?: ReactNode;
}

export interface TooltipState {
  x: number;
  y: number;
  title: string;
  rows: TooltipRow[];
}

/**
 * HTML-тултип поверх canvas: позиционируется рядом с курсором,
 * у правого края автоматически «переворачивается».
 */
export function ChartTooltip({ state, containerWidth }: { state: TooltipState | null; containerWidth: number }) {
  if (!state) return null;
  const flipX = containerWidth > 0 && state.x > containerWidth - 200;
  return (
    <div
      className="chart-tooltip"
      style={{
        left: state.x,
        top: state.y,
        transform: `translate(${flipX ? "calc(-100% - 16px)" : "16px"}, -50%)`,
      }}
    >
      <div className="chart-tooltip__title">{state.title}</div>
      {state.rows.map((row, i) => (
        <div className="chart-tooltip__row" key={i}>
          {row.color && <span className="chart-tooltip__dot" style={{ background: row.color }} />}
          <span className="chart-tooltip__label">{row.label}</span>
          <span className="chart-tooltip__value">{row.value}</span>
        </div>
      ))}
    </div>
  );
}
