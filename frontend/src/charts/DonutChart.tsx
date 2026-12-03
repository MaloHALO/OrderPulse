import { useState } from "react";
import { CHART_FONT, cssVar, useChartCanvas, withAlpha, type Point } from "./engine";
import { ChartTooltip, type TooltipState } from "./ChartTooltip";

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  slices: DonutSlice[];
  height?: number;
  centerTitle?: string;
  valueFormat?: (v: number) => string;
}

/**
 * Кольцевая диаграмма (Canvas 2D): сегменты с зазорами,
 * hover — сегмент «выдвигается», в центре — итог или данные сегмента.
 */
export function DonutChart({ slices, height = 260, centerTitle = "Всего", valueFormat = (v) => String(v) }: DonutChartProps) {
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const total = slices.reduce((s, x) => s + x.value, 0);

  const render = (ctx: CanvasRenderingContext2D, w: number, h: number, state: { progress: number; hover: Point | null }) => {
    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(w, h) / 2 - 14;
    const thickness = Math.max(18, radius * 0.38);
    const gapAngle = slices.length > 1 ? 0.035 : 0;

    if (total === 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius - thickness / 2, 0, Math.PI * 2);
      ctx.strokeStyle = cssVar("--chart-grid");
      ctx.lineWidth = thickness;
      ctx.stroke();
      ctx.fillStyle = cssVar("--chart-text");
      ctx.font = `500 13px ${CHART_FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Нет данных", cx, cy);
      return;
    }

    let start = -Math.PI / 2;
    const sweepTotal = Math.PI * 2 * state.progress;

    slices.forEach((s, i) => {
      const angle = (s.value / total) * Math.PI * 2;
      const drawAngle = Math.min(angle, Math.max(0, sweepTotal - (start + Math.PI / 2)));
      if (drawAngle <= 0.0001) {
        start += angle;
        return;
      }
      const a0 = start + gapAngle / 2;
      const a1 = start + drawAngle - gapAngle / 2;
      const isHover = hoverIdx === i;
      const mid = (a0 + a1) / 2;
      const off = isHover ? 7 : 0;
      const ox = Math.cos(mid) * off;
      const oy = Math.sin(mid) * off;

      ctx.beginPath();
      ctx.arc(cx + ox, cy + oy, radius - thickness / 2, a0, Math.max(a1, a0 + 0.001));
      ctx.strokeStyle = isHover ? s.color : withAlpha(s.color, 0.88);
      ctx.lineWidth = thickness;
      ctx.lineCap = "round";
      ctx.stroke();

      if (isHover) {
        ctx.beginPath();
        ctx.arc(cx + ox, cy + oy, radius - thickness / 2, a0, Math.max(a1, a0 + 0.001));
        ctx.strokeStyle = withAlpha(s.color, 0.25);
        ctx.lineWidth = thickness + 8;
        ctx.stroke();
      }
      start += angle;
    });
    ctx.lineCap = "butt";

    // центральный текст
    const hovered = hoverIdx !== null ? slices[hoverIdx] : null;
    ctx.textAlign = "center";
    ctx.fillStyle = cssVar("--text");
    ctx.font = `700 ${Math.min(26, radius * 0.42)}px ${CHART_FONT}`;
    ctx.textBaseline = "alphabetic";
    ctx.fillText(hovered ? valueFormat(hovered.value) : valueFormat(total), cx, cy + 2);
    ctx.fillStyle = cssVar("--chart-text");
    ctx.font = `500 11px ${CHART_FONT}`;
    ctx.textBaseline = "top";
    ctx.fillText(hovered ? hovered.label : centerTitle, cx, cy + 10);
  };

  const deps = [slices, total, hoverIdx, centerTitle, valueFormat];
  const { wrapRef, canvasRef, handleMouseMove, handleMouseLeave, size } = useChartCanvas(render, deps);

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    handleMouseMove(e);
    const rect = wrapRef.current!.getBoundingClientRect();
    const w = size.w || rect.width;
    const h = size.h || rect.height;
    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(w, h) / 2 - 14;
    const thickness = Math.max(18, radius * 0.38);
    const dx = e.clientX - rect.left - cx;
    const dy = e.clientY - rect.top - cy;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < radius - thickness || dist > radius + 8 || total === 0) {
      setTooltip(null);
      setHoverIdx(null);
      return;
    }
    let ang = Math.atan2(dy, dx) + Math.PI / 2;
    if (ang < 0) ang += Math.PI * 2;
    let acc = 0;
    let idx = 0;
    for (let i = 0; i < slices.length; i++) {
      acc += (slices[i].value / total) * Math.PI * 2;
      if (ang <= acc) {
        idx = i;
        break;
      }
    }
    setHoverIdx(idx);
    setTooltip({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      title: slices[idx].label,
      rows: [
        { color: slices[idx].color, label: "Значение", value: valueFormat(slices[idx].value) },
        { label: "Доля", value: `${((slices[idx].value / total) * 100).toFixed(1).replace(".", ",")} %` },
      ],
    });
  };

  return (
    <div className="donut">
      <div
        ref={wrapRef}
        className="chart-canvas-wrap donut__canvas"
        style={{ height }}
        onMouseMove={onMove}
        onMouseLeave={() => {
          handleMouseLeave();
          setTooltip(null);
          setHoverIdx(null);
        }}
      >
        <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block" }} />
        <ChartTooltip state={tooltip} containerWidth={size.w} />
      </div>
      <ul className="donut__legend">
        {slices.map((s, i) => (
          <li
            key={s.label}
            className={`donut__legend-item${hoverIdx === i ? " is-active" : ""}`}
            onMouseEnter={() => setHoverIdx(i)}
            onMouseLeave={() => setHoverIdx(null)}
          >
            <span className="donut__legend-dot" style={{ background: s.color }} />
            <span className="donut__legend-label">{s.label}</span>
            <span className="donut__legend-value">
              {valueFormat(s.value)}
              <em>{total > 0 ? `${((s.value / total) * 100).toFixed(0)}%` : "0%"}</em>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
