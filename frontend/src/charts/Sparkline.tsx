import { useChartCanvas, withAlpha, traceSmoothPath, makePlot, niceScale } from "./engine";

interface SparklineProps {
  values: number[];
  color: string;
  height?: number;
}

/**
 * Мини-график для KPI-карточек: гладкая линия + градиентная область.
 * Тоже рисуется на canvas — анимируется при появлении.
 */
export function Sparkline({ values, color, height = 40 }: SparklineProps) {
  const render = (ctx: CanvasRenderingContext2D, w: number, h: number, state: { progress: number }) => {
    if (values.length < 2) return;
    const plot = makePlot(w, h, { l: 2, r: 2, t: 4, b: 4 });
    const max = Math.max(...values, 1);
    const { max: axisMax } = niceScale(max, 2);
    const n = values.length;
    const px = (i: number) => plot.x + (i / (n - 1)) * plot.w;
    const py = (v: number) => plot.y + plot.h - (v / axisMax) * plot.h;

    ctx.save();
    // анимация «раскрытия» слева направо
    ctx.beginPath();
    ctx.rect(plot.x - 2, 0, (plot.w + 4) * state.progress, h);
    ctx.clip();

    const pts = values.map((v, i) => ({ x: px(i), y: py(v) }));

    // область под линией
    ctx.beginPath();
    traceSmoothPath(ctx, pts);
    ctx.lineTo(px(n - 1), plot.y + plot.h);
    ctx.lineTo(px(0), plot.y + plot.h);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, plot.y, 0, plot.y + plot.h);
    grad.addColorStop(0, withAlpha(color, 0.35));
    grad.addColorStop(1, withAlpha(color, 0.02));
    ctx.fillStyle = grad;
    ctx.fill();

    // линия
    ctx.beginPath();
    traceSmoothPath(ctx, pts);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();

    // последняя точка
    if (state.progress > 0.98) {
      const last = pts[n - 1];
      ctx.beginPath();
      ctx.arc(last.x, last.y, 3, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(last.x, last.y, 5.5, 0, Math.PI * 2);
      ctx.strokeStyle = withAlpha(color, 0.35);
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  };

  const { wrapRef, canvasRef } = useChartCanvas(render, [values, color], { duration: 900 });

  return (
    <div
      ref={wrapRef}
      className="sparkline"
      style={{ height }}
      aria-hidden
    >
      <canvas ref={canvasRef} style={{ width: "100%", height: "100%", display: "block" }} />
    </div>
  );
}
