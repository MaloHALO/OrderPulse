import { useMemo, useState } from "react";
import {
  CHART_FONT,
  cssVar,
  makePlot,
  niceScale,
  pickTickIndices,
  traceSmoothPath,
  truncateText,
  useChartCanvas,
  withAlpha,
  type Point,
  type PlotArea,
} from "./engine";
import { ChartTooltip, type TooltipState } from "./ChartTooltip";

export interface ChartSeries {
  name: string;
  color: string;
  values: number[];
  /** ось: left (по умолчанию) или right */
  axis?: "left" | "right";
  /** рисовать только линию без области */
  line?: boolean;
}

interface AreaChartProps {
  labels: string[];
  series: ChartSeries[];
  yFormat: (v: number) => string;
  y2Format?: (v: number) => string;
  height?: number;
  smooth?: boolean;
  showLegend?: boolean;
}

/**
 * Линейный график с градиентными областями (Canvas 2D).
 * Поддерживает несколько серий, вторую ось Y, crosshair и тултип.
 */
export function AreaChart({
  labels,
  series,
  yFormat,
  y2Format,
  height = 300,
  smooth = true,
  showLegend = true,
}: AreaChartProps) {
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  const hasRight = series.some((s) => s.axis === "right");

  const scales = useMemo(() => {
    const leftVals = series.filter((s) => s.axis !== "right").flatMap((s) => s.values);
    const rightVals = series.filter((s) => s.axis === "right").flatMap((s) => s.values);
    return {
      left: niceScale(Math.max(0, ...leftVals), 4),
      right: niceScale(Math.max(0, ...rightVals), 4),
    };
  }, [series]);

  const geometry = (w: number, h: number) => {
    const plot = makePlot(w, h, { l: 74, r: hasRight ? 66 : 16, t: 14, b: 30 });
    const n = labels.length;
    const px = (i: number) => (n <= 1 ? plot.x + plot.w / 2 : plot.x + (i / (n - 1)) * plot.w);
    return { plot, n, px };
  };

  const seriesPoints = (s: ChartSeries, plot: PlotArea, px: (i: number) => number, n: number): Point[] => {
    const scale = s.axis === "right" ? scales.right : scales.left;
    return s.values.slice(0, n).map((v, i) => ({
      x: px(i),
      y: plot.y + plot.h - (scale.max === 0 ? 0 : (v / scale.max) * plot.h),
    }));
  };

  const render = (ctx: CanvasRenderingContext2D, w: number, h: number, state: { progress: number; hover: Point | null }) => {
    const { plot, n, px } = geometry(w, h);
    const gridColor = cssVar("--chart-grid");
    const textColor = cssVar("--chart-text");

    // --- сетка и ось Y ---
    ctx.font = `500 11px ${CHART_FONT}`;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (const t of scales.left.ticks) {
      const y = plot.y + plot.h - (t / scales.left.max) * plot.h;
      ctx.beginPath();
      ctx.moveTo(plot.x, y);
      ctx.lineTo(plot.x + plot.w, y);
      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = textColor;
      ctx.fillText(yFormat(t), plot.x - 10, y);
    }
    if (hasRight && y2Format) {
      ctx.textAlign = "left";
      for (const t of scales.right.ticks) {
        const y = plot.y + plot.h - (t / scales.right.max) * plot.h;
        ctx.fillStyle = textColor;
        ctx.fillText(y2Format(t), plot.x + plot.w + 10, y);
      }
    }

    // --- подписи оси X ---
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const maxTicks = Math.max(2, Math.floor(plot.w / 92));
    for (const i of pickTickIndices(n, maxTicks)) {
      ctx.fillStyle = textColor;
      ctx.fillText(truncateText(ctx, labels[i], plot.w / maxTicks), px(i), plot.y + plot.h + 10);
    }

    // --- серии (клип-анимация слева направо) ---
    ctx.save();
    ctx.beginPath();
    ctx.rect(plot.x - 4, 0, (plot.w + 8) * state.progress, h);
    ctx.clip();

    for (const s of series) {
      const pts = seriesPoints(s, plot, px, n);
      if (pts.length === 0) continue;
      const isLine = s.line || s.axis === "right";

      if (!isLine) {
        ctx.beginPath();
        if (smooth) traceSmoothPath(ctx, pts);
        else {
          ctx.moveTo(pts[0].x, pts[0].y);
          pts.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
        }
        ctx.lineTo(pts[pts.length - 1].x, plot.y + plot.h);
        ctx.lineTo(pts[0].x, plot.y + plot.h);
        ctx.closePath();
        const grad = ctx.createLinearGradient(0, plot.y, 0, plot.y + plot.h);
        grad.addColorStop(0, withAlpha(s.color, 0.32));
        grad.addColorStop(0.7, withAlpha(s.color, 0.06));
        grad.addColorStop(1, withAlpha(s.color, 0.01));
        ctx.fillStyle = grad;
        ctx.fill();
      }

      ctx.beginPath();
      if (smooth) traceSmoothPath(ctx, pts);
      else {
        ctx.moveTo(pts[0].x, pts[0].y);
        pts.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
      }
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.axis === "right" ? 2 : 2.4;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      if (s.axis === "right") ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    // --- crosshair + точки ---
    if (state.hover && state.progress >= 1 && n > 0) {
      const hx = state.hover.x;
      if (hx >= plot.x - 10 && hx <= plot.x + plot.w + 10) {
        let idx = Math.round(((hx - plot.x) / plot.w) * (n - 1));
        idx = Math.max(0, Math.min(n - 1, idx));
        const x = px(idx);
        ctx.beginPath();
        ctx.moveTo(x, plot.y);
        ctx.lineTo(x, plot.y + plot.h);
        ctx.strokeStyle = cssVar("--chart-crosshair");
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
        for (const s of series) {
          const pts = seriesPoints(s, plot, px, n);
          const p = pts[idx];
          if (!p) continue;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
          ctx.fillStyle = cssVar("--surface");
          ctx.fill();
          ctx.beginPath();
          ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
          ctx.strokeStyle = s.color;
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
      }
    }
  };

  const deps = [labels, series, yFormat, y2Format, smooth, hasRight, scales];
  const { wrapRef, canvasRef, handleMouseMove, handleMouseLeave, size } = useChartCanvas(render, deps);

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    handleMouseMove(e);
    const rect = wrapRef.current!.getBoundingClientRect();
    const hx = e.clientX - rect.left;
    const { plot, n, px } = geometry(size.w || rect.width, size.h || rect.height);
    if (n === 0 || hx < plot.x - 10 || hx > plot.x + plot.w + 10) {
      setTooltip(null);
      return;
    }
    let idx = Math.round(((hx - plot.x) / plot.w) * (n - 1));
    idx = Math.max(0, Math.min(n - 1, idx));
    setTooltip({
      x: px(idx),
      y: e.clientY - rect.top,
      title: labels[idx],
      rows: series.map((s) => ({
        color: s.color,
        label: s.name,
        value: s.axis === "right" && y2Format ? y2Format(s.values[idx]) : yFormat(s.values[idx]),
      })),
    });
  };

  const onLeave = () => {
    handleMouseLeave();
    setTooltip(null);
  };

  return (
    <div className="area-chart">
      {showLegend && series.length > 0 && (
        <div className="chart-legend">
          {series.map((s) => (
            <span className="chart-legend__item" key={s.name}>
              <span className="chart-legend__dot" style={{ background: s.color }} />
              {s.name}
            </span>
          ))}
        </div>
      )}
      <div
        ref={wrapRef}
        className="chart-canvas-wrap"
        style={{ height }}
        onMouseMove={onMove}
        onMouseLeave={onLeave}
      >
        <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block" }} />
        <ChartTooltip state={tooltip} containerWidth={size.w} />
      </div>
    </div>
  );
}
