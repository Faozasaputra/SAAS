import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { usePreferencesStore } from '@/stores/preferencesStore';

export interface GradeLetterBucket {
  letter: string;
  count: number;
}

export function GradeDistributionChart({
  letters,
}: {
  letters: readonly GradeLetterBucket[];
}) {
  const isDark = usePreferencesStore((s) => s.isDark);
  const motion = usePreferencesStore((s) => s.motion);

  const axisColor = isDark ? '#94a3b8' : '#475569';
  const gridColor = isDark ? '#1e293b' : '#e2e8f0';
  const barColor = isDark ? '#34d399' : '#059669';

  const ariaSummary = `Sebaran nilai huruf. ${letters
    .map((item) => `${item.letter} ${item.count}`)
    .join(', ')}`;

  return (
    <div role="img" aria-label={ariaSummary} className="h-[220px] w-full min-w-0 overflow-hidden">
      <ResponsiveContainer width="100%" height="100%" minWidth={100} minHeight={180}>
        <BarChart data={[...letters]} margin={{ top: 16, right: 12, left: -16, bottom: 4 }}>
          <XAxis
            dataKey="letter"
            tick={{ fill: axisColor, fontSize: 13, fontWeight: 600 }}
            axisLine={{ stroke: gridColor }}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fill: axisColor, fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            formatter={(value: unknown) => [String(value), 'Jumlah mahasiswa']}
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
          <Bar
            dataKey="count"
            fill={barColor}
            radius={[6, 6, 0, 0]}
            maxBarSize={46}
            isAnimationActive={motion !== 'nonaktif'}
            animationDuration={motion === 'minimal' ? 300 : 650}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
