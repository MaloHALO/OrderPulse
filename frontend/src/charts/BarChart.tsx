import { useState } from "react";
import {
  CHART_FONT,
  cssVar,
  makePlot,
  niceScale,
  roundRectPath,
  truncateText,
  useChartCanvas,
  withAlpha,
  type Point,
} from "./engine";
import { ChartTooltip, type TooltipState } from "./ChartTooltip";

interface BarChartProps {
  labels: string[];
  values: number[];
  colors?: string[];
  baseColor?: string;
  yFormat: (v: number) => string;
  height?: number;
  tooltipSub?: (i: number) => string;
}

/**
 * Вертикальный столбчатый график (Canvas 2D):
 * скруглённые вершины, градиентная заливка, hover-подсветка, анимация роста.
 */
export function BarChart({
  labels,
  values,
  colors,
  baseColor = "#6d8bff",
  yFormat,
  height = 280,
  tooltipSub,
}: BarChartProps) {
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const { max: axisMax, ticks } = niceScale(Math.max(0, ...values), 4);

  const slotGeometry = (w: number, h: number) => {
    const plot = makePlot(w, h, { l: 74, r: 16, t: 14, b: 34 });
    const n = Math.max(values.length, 1);
    const slot = plot.w / n;
    const barW = Math.min(56, slot * 0.62);
    return { plot, n, slot, barW };
  };

  const render = (ctx: CanvasRenderingContext2D, w: number, h: number, state: { progress: number; hover: Point | null }) => {
    const { plot, n, slot, barW } = slotGeometry(w, h);
    const gridColor = cssVar("--chart-grid");
    const textColor = cssVar("--chart-text");

    // сетка + ось Y
    ctx.font = `500 11px ${CHART_FONT}`;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (const t of ticks) {
      const y = plot.y + plot.h - (t / axisMax) * plot.h;
      ctx.beginPath();
      ctx.moveTo(plot.x, y);
      ctx.lineTo(plot.x + plot.w, y);
      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = textColor;
      ctx.fillText(yFormat(t), plot.x - 10, y);
    }

    if (state.hover && state.progress >= 1) {
      const idx = Math.floor((state.hover.x - plot.x) / slot);
      const active = idx >= 0 && idx < n ? idx : null;
      if (active !== hoverIdx) setHoverIdx(active);
    }

    // столбцы
    values.forEach((v, i) => {
      const color = colors?.[i % (colors?.length || 1)] ?? baseColor;
      const cx = plot.x + slot * i + slot / 2;
      const fullH = (v / axisMax) * plot.h;
      const barH = Math.max(v > 0 ? 2 : 0, fullH * state.progress);
      const y = plot.y + plot.h - barH;
      const isHover = hoverIdx === i;

      if (isHover) {
        // подсветка слота
        ctx.fillStyle = cssVar("--chart-slot-hover");
        roundRectPath(ctx, plot.x + slot * i + 2, plot.y, slot - 4, plot.h, 8);
        ctx.fill();
      }

      if (barH > 0) {
        const grad = ctx.createLinearGradient(0, y, 0, plot.y + plot.h);
        grad.addColorStop(0, isHover ? color : withAlpha(color, 0.95));
        grad.addColorStop(1, withAlpha(color, 0.45));
        ctx.fillStyle = grad;
        roundRectPath(ctx, cx - barW / 2, y, barW, barH, 7);
        ctx.fill();

        if (isHover) {
          ctx.strokeStyle = withAlpha(color, 0.9);
          ctx.lineWidth = 1.5;
          roundRectPath(ctx, cx - barW / 2, y, barW, barH, 7);
          ctx.stroke();
        }
      }

      // подпись X
      ctx.fillStyle = isHover ? cssVar("--text") : textColor;
      ctx.font = `${isHover ? 600 : 500} 11px ${CHART_FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(truncateText(ctx, labels[i], slot - 8), cx, plot.y + plot.h + 10);
    });
  };

  const deps = [labels, values, colors, baseColor, axisMax, ticks, hoverIdx];
  const { wrapRef, canvasRef, handleMouseMove, handleMouseLeave, size } = useChartCanvas(render, deps);

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    handleMouseMove(e);
    const rect = wrapRef.current!.getBoundingClientRect();
    const w = size.w || rect.width;
    const h = size.h || rect.height;
    const { plot, n, slot } = slotGeometry(w, h);
    const idx = Math.floor((e.clientX - rect.left - plot.x) / slot);
    if (idx < 0 || idx >= n) {
      setTooltip(null);
      return;
    }
    setTooltip({
      x: plot.x + slot * idx + slot / 2,
      y: e.clientY - rect.top,
      title: labels[idx],
      rows: [
        { color: colors?.[idx % (colors?.length || 1)] ?? baseColor, label: "Значение", value: yFormat(values[idx]) },
        ...(tooltipSub ? [{ label: tooltipSub(idx) }] : []),
      ],
    });
  };

  return (
    <div
      ref={wrapRef}
      className="chart-canvas-wrap"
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
  );
}
