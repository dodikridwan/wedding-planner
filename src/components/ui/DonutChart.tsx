import React from 'react';

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  slices: DonutSlice[];
  size?: number;
  thickness?: number;
  centerLabel?: string;
  centerSublabel?: string;
  ariaLabel: string;
}

export const DonutChart: React.FC<DonutChartProps> = ({
  slices,
  size = 132,
  thickness = 22,
  centerLabel,
  centerSublabel,
  ariaLabel,
}) => {
  const total = slices.reduce((sum, s) => sum + Math.max(0, s.value), 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label={ariaLabel}
          className="-rotate-90"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--chart-track)"
            strokeWidth={thickness}
          />
          {total > 0 &&
            slices
              .filter((s) => s.value > 0)
              .map((slice, idx) => {
                const fraction = slice.value / total;
                const dashLength = fraction * circumference;
                const dashOffset = -cumulativeOffset;
                cumulativeOffset += dashLength;
                return (
                  <circle
                    key={`${slice.label}-${idx}`}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke={slice.color}
                    strokeWidth={thickness}
                    strokeDasharray={`${dashLength} ${circumference}`}
                    strokeDashoffset={dashOffset}
                    className="transition-[stroke-dasharray,stroke-dashoffset] duration-300"
                  />
                );
              })}
        </svg>
        {(centerLabel || centerSublabel) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
            {centerLabel && (
              <span className="text-base font-semibold idr-num text-[var(--ink)] leading-tight">
                {centerLabel}
              </span>
            )}
            {centerSublabel && (
              <span className="text-[11px] text-[var(--ink-muted)] leading-tight mt-0.5">
                {centerSublabel}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 w-full space-y-2 min-w-0">
        {slices.map((slice, idx) => {
          const pct = total > 0 ? Math.round((slice.value / total) * 1000) / 10 : 0;
          return (
            <div
              key={`${slice.label}-${idx}`}
              className="flex items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: slice.color }}
                  aria-hidden="true"
                />
                <span className="text-[var(--ink)] truncate">{slice.label}</span>
              </div>
              <span className="idr-num text-[var(--ink-muted)] shrink-0">{pct}%</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
