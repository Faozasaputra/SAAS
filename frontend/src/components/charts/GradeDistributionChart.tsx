import { useId } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { usePreferencesStore } from '@/stores/preferencesStore';

export interface GradeLetterBucket {
  letter: string;
  count: number;
}

function GradeTooltip({
  active,
  payload,
  total,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: GradeLetterBucket }>;
  total: number;
}) {
  if (!active || !payload?.length || !payload[0]?.payload) return null;
  const bucket = payload[0].payload;
  const share = total > 0 ? Math.round((bucket.count / total) * 100) : 0;

  return (
    <div className="min-w-[155px] rounded-xl border border-line-strong bg-surface/95 px-3.5 py-2.5 text-xs shadow-floating backdrop-blur-md">
      <p className="font-semibold text-ink">Nilai Huruf {bucket.letter}</p>
      <div className="mt-1.5 flex items-center justify-between gap-4">
        <span className="text-ink-muted">Mahasiswa</span>
        <strong className="font-mono text-sm font-bold text-ink tabular-nums">
          {bucket.count}
        </strong>
      </div>
      {total > 0 && (
        <p className="mt-1 text-[11px] text-ink-muted">
          Porsi <span className="font-mono font-semibold text-ink">{share}%</span> dari {total} dinilai
        </p>
      )}
    </div>
  );
}

export function GradeDistributionChart({
  letters,
}: {
  letters: readonly GradeLetterBucket[];
}) {
  const uid = useId().replace(/:/g, '');
  const isDark = usePreferencesStore((s) => s.isDark);
  const motion = usePreferencesStore((s) => s.motion);

  const axisColor = isDark ? '#94a3b8' : '#475569';
  const gridColor = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)';
  const labelColor = isDark ? '#e2e8f0' : '#1e293b';
  const totalCount = letters.reduce((acc, item) => acc + item.count, 0);

  const getGradeFill = (letter: string) => {
    const key = letter.trim().toUpperCase()[0];
    if (key === 'A') return `url(#${uid}-gradeA)`;
    if (key === 'B') return `url(#${uid}-gradeB)`;
    if (key === 'C') return `url(#${uid}-gradeC)`;
    if (key === 'D') return `url(#${uid}-gradeD)`;
    return `url(#${uid}-gradeE)`;
  };

  const ariaSummary = `Sebaran nilai huruf. ${letters
    .map((item) => `${item.letter} ${item.count}`)
    .join(', ')}`;

  return (
    <div role="img" aria-label={ariaSummary} className="h-[235px] w-full min-w-0 overflow-hidden">
      <ResponsiveContainer width="100%" height="100%" minWidth={100} minHeight={180}>
        <BarChart data={[...letters]} margin={{ top: 22, right: 14, left: -14, bottom: 4 }}>
          <defs>
            <linearGradient id={`${uid}-gradeA`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={isDark ? '#34d399' : '#10b981'} />
              <stop offset="100%" stopColor={isDark ? '#059669' : '#047857'} />
            </linearGradient>
            <linearGradient id={`${uid}-gradeB`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={isDark ? '#60a5fa' : '#3b82f6'} />
              <stop offset="100%" stopColor={isDark ? '#2563eb' : '#1d4ed8'} />
            </linearGradient>
            <linearGradient id={`${uid}-gradeC`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={isDark ? '#38bdf8' : '#0ea5e9'} />
              <stop offset="100%" stopColor={isDark ? '#0284c7' : '#0369a1'} />
            </linearGradient>
            <linearGradient id={`${uid}-gradeD`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={isDark ? '#fbbf24' : '#f59e0b'} />
              <stop offset="100%" stopColor={isDark ? '#d97706' : '#b45309'} />
            </linearGradient>
            <linearGradient id={`${uid}-gradeE`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={isDark ? '#f87171' : '#ef4444'} />
              <stop offset="100%" stopColor={isDark ? '#dc2626' : '#b91c1c'} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={gridColor} strokeDasharray="3 4" vertical={false} />
          <XAxis
            dataKey="letter"
            tick={{ fill: axisColor, fontSize: 13, fontWeight: 700 }}
            axisLine={{ stroke: gridColor }}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fill: axisColor, fontSize: 11.5 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{
              fill: isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(15, 23, 42, 0.04)',
              radius: 8,
            }}
            content={<GradeTooltip total={totalCount} />}
          />
          <Bar
            dataKey="count"
            radius={[8, 8, 0, 0]}
            maxBarSize={44}
            isAnimationActive={motion !== 'nonaktif'}
            animationDuration={motion === 'minimal' ? 300 : 650}
          >
            {letters.map((entry) => (
              <Cell key={entry.letter} fill={getGradeFill(entry.letter)} />
            ))}
            <LabelList
              dataKey="count"
              position="top"
              offset={6}
              style={{
                fill: labelColor,
                fontSize: 11.5,
                fontWeight: 700,
                fontFamily: 'JetBrains Mono, ui-monospace, monospace',
              }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
