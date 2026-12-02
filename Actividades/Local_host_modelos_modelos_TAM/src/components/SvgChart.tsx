export interface ChartSeries {
  label: string;
  color: string;
  x: number[];
  y: number[];
  dashed?: boolean;
  strokeWidth?: number;
}

export function SvgLineChart({
  title,
  xLabel,
  yLabel,
  series,
  logY = false,
  vLineX,
  height = 240,
}: {
  title: string;
  xLabel?: string;
  yLabel?: string;
  series: ChartSeries[];
  logY?: boolean;
  vLineX?: number;
  height?: number;
}) {
  const width = 560;
  const padL = 54;
  const padR = 16;
  const padT = 28;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const allX: number[] = [];
  const allY: number[] = [];
  for (const s of series) {
    for (let i = 0; i < s.x.length; i++) {
      const xv = s.x[i];
      const rawY = s.y[i];
      const yv = logY ? Math.log10(Math.max(1e-10, rawY)) : rawY;
      if (Number.isFinite(xv) && Number.isFinite(yv)) {
        allX.push(xv);
        allY.push(yv);
      }
    }
  }

  if (allX.length === 0 || allY.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-4 text-xs text-slate-400 text-center">
        Sin datos para graficar
      </div>
    );
  }

  let minX = Math.min(...allX);
  let maxX = Math.max(...allX);
  if (maxX === minX) {
    minX -= 1;
    maxX += 1;
  }

  let minY = Math.min(...allY);
  let maxY = Math.max(...allY);
  if (maxY === minY) {
    minY -= 0.5;
    maxY += 0.5;
  } else {
    const pad = (maxY - minY) * 0.08;
    minY -= pad;
    maxY += pad;
  }

  const mapX = (x: number) => padL + ((x - minX) / (maxX - minX)) * plotW;
  const mapY = (rawY: number) => {
    const y = logY ? Math.log10(Math.max(1e-10, rawY)) : rawY;
    return padT + plotH - ((y - minY) / (maxY - minY)) * plotH;
  };

  const formatTick = (v: number) => {
    if (logY) return `1e${v.toFixed(0)}`;
    if (Math.abs(v) >= 1000) return v.toFixed(0);
    if (Math.abs(v) >= 10) return v.toFixed(1);
    return v.toFixed(2);
  };

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minY + t * (maxY - minY));
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minX + t * (maxX - minX));

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-800">{title}</span>
        <div className="flex flex-wrap items-center gap-3">
          {series.map((s) => (
            <span
              key={s.label}
              className="inline-flex items-center gap-1.5 text-[11px] text-slate-600"
            >
              <span
                className="inline-block h-2 w-3 rounded-xs"
                style={{ backgroundColor: s.color }}
              />
              {s.label}
            </span>
          ))}
        </div>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto select-none"
      >
        {/* Grid lines */}
        {yTicks.map((yt, idx) => {
          const py = padT + plotH - ((yt - minY) / (maxY - minY)) * plotH;
          return (
            <g key={idx}>
              <line
                x1={padL}
                y1={py}
                x2={width - padR}
                y2={py}
                stroke="#e2e8f0"
                strokeWidth="1"
              />
              <text
                x={padL - 6}
                y={py + 3}
                textAnchor="end"
                fontSize="9"
                fill="#64748b"
              >
                {formatTick(yt)}
              </text>
            </g>
          );
        })}

        {xTicks.map((xt, idx) => {
          const px = mapX(xt);
          return (
            <g key={idx}>
              <line
                x1={px}
                y1={padT}
                x2={px}
                y2={padT + plotH}
                stroke="#f1f5f9"
                strokeWidth="1"
              />
              <text
                x={px}
                y={padT + plotH + 14}
                textAnchor="middle"
                fontSize="9"
                fill="#64748b"
              >
                {Math.abs(xt) >= 100 ? xt.toFixed(0) : xt.toFixed(1)}
              </text>
            </g>
          );
        })}

        {/* Axes */}
        <rect
          x={padL}
          y={padT}
          width={plotW}
          height={plotH}
          fill="none"
          stroke="#cbd5e1"
          strokeWidth="1"
        />

        {vLineX !== undefined && vLineX >= minX && vLineX <= maxX && (
          <line
            x1={mapX(vLineX)}
            y1={padT}
            x2={mapX(vLineX)}
            y2={padT + plotH}
            stroke="#0f172a"
            strokeWidth="1.2"
            strokeDasharray="4 3"
          />
        )}

        {/* Series paths */}
        {series.map((s) => {
          const pts: string[] = [];
          for (let i = 0; i < s.x.length; i++) {
            const px = mapX(s.x[i]);
            const py = mapY(s.y[i]);
            if (Number.isFinite(px) && Number.isFinite(py)) {
              pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
            }
          }
          if (pts.length === 0) return null;
          return (
            <polyline
              key={s.label}
              fill="none"
              stroke={s.color}
              strokeWidth={s.strokeWidth ?? 2}
              strokeDasharray={s.dashed ? "5 3" : undefined}
              points={pts.join(" ")}
            />
          );
        })}

        {xLabel && (
          <text
            x={padL + plotW / 2}
            y={height - 4}
            textAnchor="middle"
            fontSize="10"
            fill="#475569"
          >
            {xLabel}
          </text>
        )}
        {yLabel && (
          <text
            x={12}
            y={padT + plotH / 2}
            textAnchor="middle"
            fontSize="10"
            fill="#475569"
            transform={`rotate(-90 12 ${padT + plotH / 2})`}
          >
            {yLabel}
          </text>
        )}
      </svg>
    </div>
  );
}

export function ProbabilityBars({
  probabilities,
  predictedDigit,
}: {
  probabilities: number[];
  predictedDigit: number;
}) {
  return (
    <div className="space-y-1.5">
      {probabilities.map((prob, digit) => {
        const pct = Math.max(0, Math.min(100, prob * 100));
        const isWinner = digit === predictedDigit;
        return (
          <div key={digit} className="flex items-center gap-2 text-xs">
            <span
              className={`w-5 font-mono text-right ${
                isWinner ? "font-bold text-blue-700" : "text-slate-600"
              }`}
            >
              {digit}
            </span>
            <div className="flex-1 h-3 rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  isWinner ? "bg-blue-600" : "bg-slate-400"
                }`}
                style={{ width: `${Math.max(pct, pct > 0.2 ? 1.5 : 0)}%` }}
              />
            </div>
            <span
              className={`w-14 font-mono text-right ${
                isWinner ? "font-semibold text-blue-700" : "text-slate-500"
              }`}
            >
              {pct.toFixed(2)}%
            </span>
          </div>
        );
      })}
    </div>
  );
}
