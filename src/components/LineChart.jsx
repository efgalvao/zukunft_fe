// src/components/LineChart.jsx
//
// Gráfico de linhas em SVG puro (sem bibliotecas externas — o `package.json` não
// possui lib de charts e o `.clinerules` proíbe adicionar dependências sem
// aprovação). Substitui o Chartkick usado no organizer_v2
// (`_past_month_reports_charts.html.erb`).
//
// Props:
// - series: [{ key, label, color, points: [{ label, value }] }]
// - height: altura em pixels do viewBox (default 260)
// - emptyMessage: texto exibido quando não há pontos
import { useMemo } from "react";

const VIEWBOX_WIDTH = 720;
const PADDING = { top: 16, right: 16, bottom: 34, left: 68 };

function toNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function formatCompact(value) {
  return new Intl.NumberFormat("pt-BR", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

function buildScale(values) {
  const max = Math.max(...values, 0);
  const min = Math.min(...values, 0);

  if (max === min) {
    return { min: min === 0 ? -1 : min, max: max === 0 ? 1 : max };
  }

  const span = max - min;

  // Respiro de 10% para as linhas não encostarem nas bordas.
  return { min: min - span * 0.1, max: max + span * 0.1 };
}

function buildChart(series, height) {
  const visibleSeries = series
    .map((item) => ({
      ...item,
      points: (item.points ?? []).map((point) => ({
        label: point.label,
        value: toNumber(point.value),
      })),
    }))
    .filter((item) => item.points.length > 0);

  const labels = visibleSeries.reduce(
    (longest, item) => (item.points.length > longest.length ? item.points : longest),
    []
  );

  const values = visibleSeries.flatMap((item) => item.points.map((point) => point.value));
  const scale = buildScale(values);

  const plotWidth = VIEWBOX_WIDTH - PADDING.left - PADDING.right;
  const plotHeight = height - PADDING.top - PADDING.bottom;

  const xFor = (index) => {
    if (labels.length <= 1) return PADDING.left + plotWidth / 2;
    return PADDING.left + (plotWidth * index) / (labels.length - 1);
  };

  const yFor = (value) => {
    const ratio = (value - scale.min) / (scale.max - scale.min);
    return PADDING.top + plotHeight - ratio * plotHeight;
  };

  const ticks = Array.from({ length: 5 }, (_, index) => {
    const value = scale.min + ((scale.max - scale.min) * index) / 4;
    return { value, y: yFor(value) };
  });

  // Evita poluir o eixo X quando há muitos meses.
  const labelStep = Math.max(1, Math.ceil(labels.length / 6));

  return { visibleSeries, labels, xFor, yFor, ticks, labelStep };
}

export default function LineChart({
  series = [],
  height = 260,
  emptyMessage = "Sem dados para exibir.",
}) {
  const chart = useMemo(() => buildChart(series, height), [series, height]);

  if (chart.visibleSeries.length === 0) {
    return <p className="line-chart-empty">{emptyMessage}</p>;
  }

  return (
    <div className="line-chart">
      <ul className="line-chart-legend">
        {chart.visibleSeries.map((item) => (
          <li key={item.key ?? item.label}>
            <span className="line-chart-dot" style={{ backgroundColor: item.color }} />
            <span>{item.label}</span>
          </li>
        ))}
      </ul>

      <svg
        className="line-chart-svg"
        viewBox={`0 0 ${VIEWBOX_WIDTH} ${height}`}
        role="img"
        aria-label="Relatórios dos meses anteriores"
      >
        {chart.ticks.map((tick) => (
          <g key={tick.y}>
            <line
              x1={PADDING.left}
              x2={VIEWBOX_WIDTH - PADDING.right}
              y1={tick.y}
              y2={tick.y}
              className="line-chart-grid"
            />
            <text x={PADDING.left - 12} y={tick.y + 4} textAnchor="end" className="line-chart-axis">
              {formatCompact(tick.value)}
            </text>
          </g>
        ))}

        {chart.labels.map((point, index) =>
          index % chart.labelStep === 0 ? (
            <text
              key={`${point.label}-${index}`}
              x={chart.xFor(index)}
              y={height - PADDING.bottom + 22}
              textAnchor="middle"
              className="line-chart-axis"
            >
              {point.label}
            </text>
          ) : null
        )}

        {chart.visibleSeries.map((item) => (
          <g key={item.key ?? item.label}>
            <polyline
              points={item.points
                .map((point, index) => `${chart.xFor(index)},${chart.yFor(point.value)}`)
                .join(" ")}
              fill="none"
              stroke={item.color}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {item.points.map((point, index) => (
              <circle
                key={`${item.key ?? item.label}-${point.label}-${index}`}
                cx={chart.xFor(index)}
                cy={chart.yFor(point.value)}
                r="3.5"
                fill={item.color}
              >
                <title>{`${item.label} · ${point.label}: ${formatCompact(point.value)}`}</title>
              </circle>
            ))}
          </g>
        ))}
      </svg>

      <style>{`
        .line-chart {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .line-chart-legend {
          display: flex;
          flex-wrap: wrap;
          gap: 16px;
          margin: 0;
          padding: 0;
          list-style: none;
        }

        .line-chart-legend li {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 13px;
          color: var(--text);
        }

        .line-chart-dot {
          width: 10px;
          height: 10px;
          border-radius: 50%;
          flex-shrink: 0;
        }

        .line-chart-svg {
          width: 100%;
          height: auto;
          overflow: visible;
        }

        .line-chart-grid {
          stroke: var(--border);
          stroke-width: 1;
          stroke-dasharray: 4 4;
        }

        .line-chart-axis {
          fill: var(--text);
          font-size: 11px;
          font-family: var(--mono);
        }

        .line-chart-empty {
          color: var(--text);
          font-style: italic;
          margin: 0;
        }
      `}</style>
    </div>
  );
}
