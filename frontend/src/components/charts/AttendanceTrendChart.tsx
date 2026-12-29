import {
  CartesianGrid,
  Line,
  LineChart,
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

export function AttendanceTrendChart({
  data,
  threshold,
}: {
  data: readonly AttendanceTrendPoint[];
  threshold: number;
}) {
  const isDark = usePreferencesStore((s) => s.isDark);
  const motion = usePreferencesStore((s) => s.motion);

  const chartData = data.map((row) => ({
    label: `P${row.meeting}`,
    percent: row.percent === null ? null : Number(row.percent.toFixed(2)),
  }));

  const axisColor = isDark ? '#94a3b8' : '#475569';
  const gridColor = isDark ? '#1e293b' : '#e2e8f0';
  const lineColor = isDark ? '#34d399' : '#047857';
  const limitColor = isDark ? '#fbbf24' : '#d97706';

  const ariaSummary = `Kehadiran per pertemuan. ${data
    .map((item) => `P${item.meeting} ${formatPercent(item.percent)}`)
    .join(', ')}`;

  return (
    <div role="img" aria-label={ariaSummary} className="h-[250px] w-full min-w-0 overflow-hidden">
      <ResponsiveContainer width="100%" height="100%" minWidth={100} minHeight={200}>
        <LineChart data={chartData} margin={{ top: 14, right: 16, left: -12, bottom: 4 }}>
          <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: axisColor, fontSize: 12 }}
            axisLine={{ stroke: gridColor }}
            tickLine={false}
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tickFormatter={(val: number) => `${val}%`}
            tick={{ fill: axisColor, fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            formatter={(value: unknown) => [
              formatPercent(typeof value === 'number' ? value : Number(value)),
              'Kehadiran',
            ]}
            contentStyle={{
              backgroundColor: isDark ? '#0f172a' : '#1e293b',
              border: 'none',
              borderRadius: '0.5rem',
              color: '#f8fafc',
              fontSize: '12px',
            }}
            itemStyle={{ color: '#f8fafc' }}
            labelStyle={{ color: '#cbd5e1', fontWeight: 600 }}
          />
          <ReferenceLine
            y={threshold}
            stroke={limitColor}
            strokeDasharray="6 5"
            strokeWidth={1.5}
            label={{
              value: `Batas ${formatPercent(threshold)}`,
              position: 'insideBottomRight',
              fill: limitColor,
              fontSize: 11,
              fontWeight: 600,
            }}
          />
          <Line
            type="monotone"
            dataKey="percent"
            stroke={lineColor}
            strokeWidth={2.25}
            dot={{ r: 4, fill: lineColor }}
            activeDot={{ r: 6 }}
            isAnimationActive={motion !== 'nonaktif'}
            animationDuration={motion === 'minimal' ? 300 : 700}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
