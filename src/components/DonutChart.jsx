// src/components/DonutChart.jsx
//
// Gráfico de rosca em SVG puro (sem bibliotecas externas — o `package.json` não
// possui lib de charts e o `.clinerules` proíbe adicionar dependências sem
// aprovação). Segue o mesmo padrão do `LineChart.jsx`.
//
// Props:
// - segments: [{ key?, label, value, color? }]
// - size: diâmetro em pixels (default 220)
// - thickness: espessura do anel (default 26)
// - centerLabel / centerValue: conteúdo do centro (ex.: "Total" / "R$ 1.200,00")
// - emptyMessage: texto exibido quando não há valores positivos
// - showLegend: exibe a legenda abaixo do gráfico (default true)
import { useMemo } from "react";

const DEFAULT_COLORS = [
  "var(--accent)",
  "#f59e0b",
  "#22c55e",
  "#3b82f6",
  "#ec4899",
  "#14b8a6",
  "#eab308",
  "#ef4444",
  "#8b5cf6",
];

function toNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

function formatCurrency(value) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

function formatPercentage(value) {
  return `${value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
}

/**
 * Normaliza os segmentos, descarta valores não positivos e calcula o
 * percentual/offset de cada arco sobre o total.
 */
function buildSegments(segments) {
  const prepared = (segments ?? [])
    .map((segment, index) => ({
      key: segment?.key ?? `${segment?.label ?? "segmento"}-${index}`,
      label: segment?.label ?? "—",
      value: toNumber(segment?.value),
      color: segment?.color ?? DEFAULT_COLORS[index % DEFAULT_COLORS.length],
    }))
    .filter((segment) => segment.value > 0);

  const total = prepared.reduce((sum, segment) => sum + segment.value, 0);

  let offset = 0;
  const withShare = prepared.map((segment) => {
    const percentage = total > 0 ? (segment.value / total) * 100 : 0;
    const entry = { ...segment, percentage, offset };
    offset += percentage;
    return entry;
  });

  return { segments: withShare, total };
}
export default function DonutChart({
  segments = [],
  size = 220,
  thickness = 26,
  centerLabel,
  centerValue,
  emptyMessage = "Sem dados para exibir.",
  showLegend = true,
}) {
  const chart = useMemo(() => buildSegments(segments), [segments]);

  if (chart.segments.length === 0) {
    return <p className="donut-empty">{emptyMessage}</p>;
  }

  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  return (
    <div className="donut-chart">
      <svg
        className="donut-svg"
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={centerLabel ? `Distribuição de ${centerLabel}` : "Distribuição"}
      >
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="var(--border)"
          strokeWidth={thickness}
        />

        <g transform={`rotate(-90 ${center} ${center})`}>
          {chart.segments.map((segment) => {
            const dash = (segment.percentage / 100) * circumference;

            return (
              <circle
                key={segment.key}
                cx={center}
                cy={center}
                r={radius}
                fill="none"
                stroke={segment.color}
                strokeWidth={thickness}
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-(segment.offset / 100) * circumference}
                strokeLinecap="butt"
              >
                <title>{`${segment.label}: ${formatCurrency(segment.value)} (${formatPercentage(segment.percentage)})`}</title>
              </circle>
            );
          })}
        </g>

        {centerLabel ? (
          <text
            x={center}
            y={centerValue ? center - 4 : center + 4}
            textAnchor="middle"
            className="donut-center-label"
          >
            {centerLabel}
          </text>
        ) : null}

        {centerValue ? (
          <text x={center} y={center + 16} textAnchor="middle" className="donut-center-value">
            {centerValue}
          </text>
        ) : null}
      </svg>

      {showLegend ? (
        <ul className="donut-legend">
          {chart.segments.map((segment) => (
            <li key={segment.key}>
              <span className="donut-dot" style={{ backgroundColor: segment.color }} />
              <span className="donut-legend-label">{segment.label}</span>
              <span className="donut-legend-value">
                {formatCurrency(segment.value)} · {formatPercentage(segment.percentage)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <style>{`
        .donut-chart {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 16px;
          width: 100%;
        }

        .donut-svg {
          width: 100%;
          max-width: 240px;
          height: auto;
        }

        .donut-center-label {
          fill: var(--text);
          font-size: 12px;
          font-family: var(--sans);
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .donut-center-value {
          fill: var(--text-h);
          font-size: 14px;
          font-family: var(--mono);
          font-weight: 600;
        }

        .donut-legend {
          list-style: none;
          margin: 0;
          padding: 0;
          width: 100%;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .donut-legend li {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 13px;
          color: var(--text-h);
        }

        .donut-dot {
          width: 10px;
          height: 10px;
          border-radius: 50%;
          flex-shrink: 0;
        }

        .donut-legend-label {
          flex: 1;
          text-align: left;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .donut-legend-value {
          font-family: var(--mono);
          font-size: 12px;
          color: var(--text);
          text-align: right;
          white-space: nowrap;
        }

        .donut-empty {
          color: var(--text);
          font-style: italic;
          margin: 0;
        }
      `}</style>
    </div>
  );
}
