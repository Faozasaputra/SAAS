import { useNavigate } from 'react-router-dom';
import {
  Bar,
  BarChart,
  Cell,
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
  const isDark = usePreferencesStore((s) => s.isDark);
  const motion = usePreferencesStore((s) => s.motion);

  const formatVal = (val: number) => (unit === '%' ? formatPercent(val) : formatNumber(val));
  const axisColor = isDark ? '#cbd5e1' : '#334155';
  const gridColor = isDark ? '#1e293b' : '#e2e8f0';
  const limitColor = isDark ? '#fbbf24' : '#d97706';

  const getBarColor = (zone?: AttendanceZone) => {
    if (zone === 'kurang') return isDark ? '#f87171' : '#dc2626';
    if (zone === 'mendekati') return isDark ? '#fbbf24' : '#d97706';
    return isDark ? '#34d399' : '#059669';
  };

  const chartData = rows.map((row) => ({
    ...row,
    shortLabel: row.label.length > 24 ? `${row.label.slice(0, 23)}…` : row.label,
    roundedValue: Number(row.value.toFixed(2)),
  }));

  const height = Math.max(210, rows.length * 40 + 36);
  const ariaSummary = `${metricName}. ${rows
    .map((row) => `${row.label} ${formatVal(row.value)}`)
    .join(', ')}`;

  return (
    <div role="img" aria-label={ariaSummary} style={{ height }} className="w-full min-w-0 overflow-hidden">
      <ResponsiveContainer width="100%" height="100%" minWidth={100} minHeight={180}>
        <BarChart
          data={chartData}
          layout="vertical"
          margin={{ top: threshold ? 18 : 6, right: 28, left: 8, bottom: 6 }}
        >
          <XAxis type="number" domain={[0, 100]} hide />
          <YAxis
            type="category"
            dataKey="shortLabel"
            width={150}
            tick={{ fill: axisColor, fontSize: 12 }}
            axisLine={{ stroke: gridColor }}
            tickLine={false}
          />
          <Tooltip
            formatter={(value: unknown) => [
              formatVal(typeof value === 'number' ? value : Number(value)),
              metricName,
            ]}
            labelFormatter={(_, payload) =>
              (payload?.[0]?.payload as { label?: string } | undefined)?.label ?? ''
            }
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
          {threshold !== undefined && (
            <ReferenceLine
              x={threshold}
              stroke={limitColor}
              strokeDasharray="6 5"
              strokeWidth={1.5}
              label={{
                value: `Batas ${formatPercent(threshold)}`,
                position: 'top',
                fill: limitColor,
                fontSize: 11,
                fontWeight: 600,
              }}
            />
          )}
          <Bar
            dataKey="roundedValue"
            radius={[0, 6, 6, 0]}
            maxBarSize={22}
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
              <Cell key={entry.id} fill={getBarColor(entry.zone)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
