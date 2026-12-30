import { useId } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { usePreferencesStore } from '@/stores/preferencesStore';
import type { AttendanceZone } from '@/types/domain';
import { formatNumber, formatPercent } from '@/utils/format';

export interface ClassComparisonRow {
  id: number;
  label: string;
  value: number;
  zone?: AttendanceZone;
}

interface ComparisonDatum extends ClassComparisonRow {
  shortLabel: string;
  roundedValue: number;
}

function zoneStatusText(zone?: AttendanceZone): string | null {
  if (zone === 'kurang') return 'Di bawah batas';
  if (zone === 'mendekati') return 'Mendekati batas';
  if (zone === 'aman') return 'Memenuhi batas';
  return null;
}

function ComparisonTooltip({
  active,
  payload,
  metricName,
  formatVal,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: ComparisonDatum }>;
  metricName: string;
  formatVal: (val: number) => string;
}) {
  if (!active || !payload?.length || !payload[0]?.payload) return null;
  const row = payload[0].payload;
  const statusText = zoneStatusText(row.zone);
  const dotClass =
    row.zone === 'kurang'
      ? 'bg-danger'
      : row.zone === 'mendekati'
        ? 'bg-warning'
        : row.zone === 'aman'
          ? 'bg-success'
          : 'bg-brand';

  return (
    <div className="min-w-[180px] max-w-[260px] rounded-xl border border-line-strong bg-surface/95 px-3.5 py-2.5 text-xs shadow-floating backdrop-blur-md">
      <p className="font-semibold leading-snug text-ink">{row.label}</p>
      <div className="mt-1.5 flex items-center justify-between gap-4">
        <span className="inline-flex items-center gap-1.5 text-ink-muted">
          <span className={`h-2 w-2 rounded-full ${dotClass}`} aria-hidden="true" />
          {metricName}
        </span>
        <strong className="font-mono text-sm font-bold text-ink tabular-nums">
          {formatVal(row.roundedValue)}
        </strong>
      </div>
      {statusText && (
        <p className="mt-1 text-[11px] font-medium text-ink-muted">{statusText}</p>
      )}
      <p className="mt-1.5 border-t border-line pt-1 text-[10px] text-ink-subtle">
        Klik batang untuk membuka rincian kelas
      </p>
    </div>
  );
}

export function ClassComparisonBarChart({
  rows,
  metricName,
  unit = '',
  threshold,
}: {
  rows: readonly ClassComparisonRow[];
  metricName: string;
  unit?: '%' | '';
  threshold?: number;
}) {
  const navigate = useNavigate();
  const uid = useId().replace(/:/g, '');
  const isDark = usePreferencesStore((s) => s.isDark);
  const motion = usePreferencesStore((s) => s.motion);

  const formatVal = (val: number) => (unit === '%' ? formatPercent(val) : formatNumber(val));
  const axisColor = isDark ? '#cbd5e1' : '#334155';
  const gridColor = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)';
  const trackFill = isDark ? 'rgba(148, 163, 184, 0.10)' : 'rgba(15, 23, 42, 0.05)';
  const limitColor = isDark ? '#fbbf24' : '#b45309';
  const labelColor = isDark ? '#e2e8f0' : '#1e293b';

  const getGradientUrl = (zone?: AttendanceZone) => {
    if (zone === 'kurang') return `url(#${uid}-danger)`;
    if (zone === 'mendekati') return `url(#${uid}-warning)`;
    if (unit === '%') return `url(#${uid}-success)`;
    return `url(#${uid}-academic)`;
  };

  const chartData: ComparisonDatum[] = rows.map((row) => ({
    ...row,
    shortLabel: row.label.length > 24 ? `${row.label.slice(0, 23)}…` : row.label,
    roundedValue: Number(row.value.toFixed(1)),
  }));

  const height = Math.max(220, rows.length * 44 + 42);
  const ariaSummary = `${metricName}. ${rows
    .map((row) => `${row.label} ${formatVal(row.value)}`)
    .join(', ')}`;

  return (
    <div
      role="img"
      aria-label={ariaSummary}
      style={{ height }}
      className="w-full min-w-0 overflow-hidden"
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={100} minHeight={180}>
        <BarChart
          data={chartData}
          layout="vertical"
          margin={{ top: threshold !== undefined ? 22 : 8, right: 54, left: 6, bottom: 8 }}
          barCategoryGap="24%"
        >
          <defs>
            <linearGradient id={`${uid}-success`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={isDark ? '#059669' : '#047857'} />
              <stop offset="100%" stopColor={isDark ? '#34d399' : '#10b981'} />
            </linearGradient>
            <linearGradient id={`${uid}-warning`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={isDark ? '#d97706' : '#b45309'} />
              <stop offset="100%" stopColor={isDark ? '#fbbf24' : '#f59e0b'} />
            </linearGradient>
            <linearGradient id={`${uid}-danger`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={isDark ? '#dc2626' : '#b91c1c'} />
              <stop offset="100%" stopColor={isDark ? '#f87171' : '#ef4444'} />
            </linearGradient>
            <linearGradient id={`${uid}-academic`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={isDark ? '#2563eb' : '#1e40af'} />
              <stop offset="100%" stopColor={isDark ? '#60a5fa' : '#3b82f6'} />
            </linearGradient>
          </defs>

          <CartesianGrid stroke={gridColor} strokeDasharray="3 4" horizontal={false} />
          <XAxis
            type="number"
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tickFormatter={(v: number) => (unit === '%' ? `${v}%` : String(v))}
            tick={{ fill: isDark ? '#94a3b8' : '#64748b', fontSize: 11 }}
            axisLine={{ stroke: gridColor }}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="shortLabel"
            width={154}
            tick={{ fill: axisColor, fontSize: 12, fontWeight: 500 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{
              fill: isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(15, 23, 42, 0.04)',
              radius: 8,
            }}
            content={<ComparisonTooltip metricName={metricName} formatVal={formatVal} />}
          />
          {threshold !== undefined && (
            <ReferenceLine
              x={threshold}
              stroke={limitColor}
              strokeDasharray="5 4"
              strokeWidth={1.75}
              label={{
                value: `Batas ${formatPercent(threshold)}`,
                position: 'top',
                fill: limitColor,
                fontSize: 11,
                fontWeight: 700,
              }}
            />
          )}
          <Bar
            dataKey="roundedValue"
            radius={[0, 7, 7, 0]}
            maxBarSize={22}
            background={{ fill: trackFill, radius: 7 }}
            className="cursor-pointer"
            isAnimationActive={motion !== 'nonaktif'}
            animationDuration={motion === 'minimal' ? 300 : 650}
            onClick={(entry) => {
              const targetId = (entry as unknown as { id?: number })?.id;
              if (typeof targetId === 'number') {
                navigate(`/kelas/${targetId}`);
              }
            }}
          >
            {chartData.map((entry) => (
              <Cell key={entry.id} fill={getGradientUrl(entry.zone)} />
            ))}
            <LabelList
              dataKey="roundedValue"
              position="right"
              offset={8}
              formatter={(v: unknown) => formatVal(typeof v === 'number' ? v : Number(v))}
              style={{
                fill: labelColor,
                fontSize: 11.5,
                fontWeight: 600,
                fontFamily: 'JetBrains Mono, ui-monospace, monospace',
              }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
