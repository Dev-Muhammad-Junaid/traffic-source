import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceArea,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { useChartTheme } from '@/hooks/useChartTheme';
import { fillDailyGaps } from '@/components/charts/TimeSeriesChart';

const shortDate = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const monthLabel = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' });

// Legend text stays in the text ink; the swatch beside it carries the series colour.
const inkLabel = (value) => <span style={{ color: 'var(--ink)' }}>{value}</span>;

function tooltipStyle(ct) {
  return {
    contentStyle: { background: ct.tooltipBg, border: `1px solid ${ct.tooltipBorder}`, borderRadius: 0, fontSize: 13, color: ct.tooltipText, boxShadow: ct.tooltipShadow },
    labelStyle: { color: ct.tooltipLabel },
  };
}

/**
 * Daily Search Console clicks (or impressions) with Google's ranking updates
 * as shaded bands, so a drop can be read against the update that caused it.
 * One measure per chart: clicks and impressions are two small charts.
 */
export function UpdatesChart({ series, updates, metric = 'clicks', label = 'Clicks', small = false }) {
  const ct = useChartTheme();
  const data = fillDailyGaps(series || [], metric);
  if (!data.length) return null;
  const first = data[0].date;
  const last = data[data.length - 1].date;
  const bands = (updates || [])
    .map((u) => ({ ...u, x1: u.begins_at.slice(0, 10), x2: (u.ends_at || `${last}`).slice(0, 10) }))
    .filter((u) => u.x2 >= first && u.x1 <= last)
    .map((u) => ({ ...u, x1: u.x1 < first ? first : u.x1, x2: u.x2 > last ? last : u.x2 }));
  const long = data.length > 120;
  return (
    <div className={`sp-growth-chart${small ? ' is-small' : ''}`} role="img" aria-label={`${label} per day with Google ranking updates shaded`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 18, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={ct.grid} />
          <XAxis dataKey="date" tick={{ fontSize: 11, fill: ct.axis }} tickFormatter={long ? monthLabel : shortDate} minTickGap={long ? 40 : 24} stroke={ct.axisLine} />
          <YAxis tick={{ fontSize: 11, fill: ct.axis }} width={44} allowDecimals={false} stroke={ct.axisLine} />
          {bands.map((b) => (
            <ReferenceArea
              key={b.id}
              x1={b.x1}
              x2={b.x2 === b.x1 ? undefined : b.x2}
              fill="var(--growth-band)"
              stroke="none"
              ifOverflow="visible"
              label={small ? undefined : { value: b.kind === 'core' ? 'Core' : b.kind === 'spam' ? 'Spam' : 'Update', position: 'insideTop', fontSize: 10, fill: ct.axis, offset: -14 }}
            />
          ))}
          <Tooltip
            {...tooltipStyle(ct)}
            labelFormatter={(d) => {
              const hit = bands.find((b) => d >= b.x1 && d <= b.x2);
              return hit ? `${shortDate(d)} · ${hit.title}${hit.ends_at ? '' : ' (rolling out)'}` : shortDate(d);
            }}
            formatter={(v) => [Number(v).toLocaleString('en-US'), label]}
          />
          <Line type="monotone" dataKey={metric} stroke="var(--growth-a)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export const RANK_BANDS = [
  { key: '1-3', label: 'Top 3', color: 'var(--rank-1)' },
  { key: '4-10', label: '4–10', color: 'var(--rank-2)' },
  { key: '11-20', label: '11–20', color: 'var(--rank-3)' },
  { key: '21-50', label: '21–50', color: 'var(--rank-4)' },
  { key: '51+', label: '51+', color: 'var(--rank-5)' },
];

/** Keywords per ranking band per week (the "organic positions" chart), from your own Search Console data. */
export function RankingChart({ distribution }) {
  const ct = useChartTheme();
  if (!distribution?.length) return null;
  return (
    <div className="sp-growth-chart" role="img" aria-label="Keywords by ranking position per week">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={distribution} margin={{ top: 8, right: 12, left: 0, bottom: 0 }} barCategoryGap={6}>
          <CartesianGrid vertical={false} stroke={ct.grid} />
          <XAxis dataKey="week" tick={{ fontSize: 11, fill: ct.axis }} tickFormatter={shortDate} stroke={ct.axisLine} />
          <YAxis tick={{ fontSize: 11, fill: ct.axis }} width={44} allowDecimals={false} stroke={ct.axisLine} />
          <Tooltip {...tooltipStyle(ct)} cursor={{ fill: 'var(--growth-band)' }} labelFormatter={(w) => `Week of ${shortDate(w)}`} />
          <Legend iconType="square" wrapperStyle={{ fontSize: 12 }} formatter={inkLabel} itemSorter={(item) => RANK_BANDS.findIndex((b) => b.label === item.value)} />
          {RANK_BANDS.map((b, i) => (
            <Bar
              key={b.key}
              dataKey={b.key}
              name={b.label}
              stackId="r"
              fill={b.color}
              stroke="var(--surface)"
              strokeWidth={1}
              radius={i === RANK_BANDS.length - 1 ? [4, 4, 0, 0] : 0}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Weekly share of tracked AI answers that name you and that cite you. */
export function AiTrendChart({ trend }) {
  const ct = useChartTheme();
  if (!trend || trend.length < 2) return null;
  return (
    <div className="sp-growth-chart is-small" role="img" aria-label="Share of AI answers naming and citing you per week">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={trend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={ct.grid} />
          <XAxis dataKey="week" tick={{ fontSize: 11, fill: ct.axis }} tickFormatter={shortDate} stroke={ct.axisLine} />
          <YAxis tick={{ fontSize: 11, fill: ct.axis }} width={40} domain={[0, 100]} tickFormatter={(v) => `${v}%`} stroke={ct.axisLine} />
          <Tooltip {...tooltipStyle(ct)} labelFormatter={(w) => `Week of ${shortDate(w)}`} formatter={(v, n) => [`${v}%`, n]} />
          <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} formatter={inkLabel} />
          <Line type="monotone" dataKey="mention_rate" name="Names you" stroke="var(--growth-a)" strokeWidth={2} dot={{ r: 4 }} isAnimationActive={false} />
          <Line type="monotone" dataKey="citation_rate" name="Cites your pages" stroke="var(--growth-b)" strokeWidth={2} dot={{ r: 4 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
