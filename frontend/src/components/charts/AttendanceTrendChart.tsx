import { useId } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { formatPercent } from '@/utils/format';

export interface AttendanceTrendPoint {
  meeting: number;
  percent: number | null;
}

interface TrendDatum {
  label: string;
  meeting: number;
  percent: number | null;
}

function TrendTooltip({
  active,
  payload,
  threshold,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: TrendDatum }>;
  threshold: number;
}) {
  if (!active || !payload?.length || !payload[0]?.payload) return null;
  const row = payload[0].payload;
  const met = row.percent !== null && row.percent >= threshold;

  return (
    <div className="min-w-[168px] rounded-xl border border-line-strong bg-surface/95 px-3.5 py-2.5 text-xs shadow-floating backdrop-blur-md">
      <p className="font-semibold text-ink">Pertemuan {row.meeting}</p>
      <div className="mt-1.5 flex items-center justify-between gap-4">
        <span className="text-ink-muted">Kehadiran</span>
        <strong className="font-mono text-sm font-bold text-ink tabular-nums">
          {formatPercent(row.percent)}
        </strong>
      </div>
      {row.percent !== null && (
        <p
          className={`mt-1 text-[11px] font-semibold ${
            met ? 'text-success-ink' : 'text-danger-ink'
          }`}
        >
          {met
            ? `Memenuhi batas (${formatPercent(threshold)})`
            : `Di bawah batas (${formatPercent(threshold)})`}
        </p>
      )}
    </div>
  );
}

export function AttendanceTrendChart({
  data,
  threshold,
}: {
  data: readonly AttendanceTrendPoint[];
  threshold: number;
}) {
  const uid = useId().replace(/:/g, '');
  const isDark = usePreferencesStore((s) => s.isDark);
  const motion = usePreferencesStore((s) => s.motion);

  const chartData: TrendDatum[] = data.map((row) => ({
    label: `P${row.meeting}`,
    meeting: row.meeting,
    percent: row.percent === null ? null : Number(row.percent.toFixed(1)),
  }));

  const axisColor = isDark ? '#94a3b8' : '#475569';
  const gridColor = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)';
  const strokeColor = isDark ? '#34d399' : '#047857';
  const dotFill = isDark ? '#161b22' : '#ffffff';
  const limitColor = isDark ? '#fbbf24' : '#b45309';

  const ariaSummary = `Kehadiran per pertemuan. ${data
    .map((item) => `P${item.meeting} ${formatPercent(item.percent)}`)
    .join(', ')}`;

  return (
    <div role="img" aria-label={ariaSummary} className="h-[260px] w-full min-w-0 overflow-hidden">
      <ResponsiveContainer width="100%" height="100%" minWidth={100} minHeight={200}>
        <AreaChart data={chartData} margin={{ top: 16, right: 18, left: -10, bottom: 4 }}>
          <defs>
            <linearGradient id={`${uid}-trendArea`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity={isDark ? 0.3 : 0.22} />
              <stop offset="85%" stopColor={strokeColor} stopOpacity={0.02} />
              <stop offset="100%" stopColor={strokeColor} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={gridColor} strokeDasharray="3 4" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: axisColor, fontSize: 12, fontWeight: 500 }}
            axisLine={{ stroke: gridColor }}
            tickLine={false}
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tickFormatter={(val: number) => `${val}%`}
            tick={{ fill: axisColor, fontSize: 11.5 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ stroke: strokeColor, strokeWidth: 1, strokeDasharray: '3 3' }}
            content={<TrendTooltip threshold={threshold} />}
          />
          <ReferenceLine
            y={threshold}
            stroke={limitColor}
            strokeDasharray="5 4"
            strokeWidth={1.6}
            label={{
              value: `Batas ${formatPercent(threshold)}`,
              position: 'insideBottomRight',
              fill: limitColor,
              fontSize: 11,
              fontWeight: 700,
            }}
          />
          <Area
            type="monotone"
            dataKey="percent"
            stroke={strokeColor}
            strokeWidth={2.5}
            fill={`url(#${uid}-trendArea)`}
            connectNulls={false}
            dot={{ r: 4, fill: dotFill, stroke: strokeColor, strokeWidth: 2.25 }}
            activeDot={{ r: 6, fill: strokeColor, stroke: dotFill, strokeWidth: 2 }}
            isAnimationActive={motion !== 'nonaktif'}
            animationDuration={motion === 'minimal' ? 300 : 700}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
