import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { useChartTheme } from '@/hooks/useChartTheme';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Daily series from APIs skip days with nothing in them, and an area chart
 * would draw straight across those gaps (two lone days read as a solid
 * block). Fill every missing day between the first and last (or the given
 * range) with 0. Hourly or other series are left as they are.
 */
export function fillDailyGaps(data, dataKey, range) {
  if (!Array.isArray(data) || !data.length || !data.every((d) => DAY.test(String(d.date)))) return data || [];
  const byDate = new Map(data.map((d) => [d.date, d]));
  const dates = data.map((d) => d.date).sort();
  const from = range?.from && DAY.test(range.from) ? range.from : dates[0];
  const to = range?.to && DAY.test(range.to) ? range.to : dates[dates.length - 1];
  const out = [];
  for (let t = Date.parse(`${from}T00:00:00Z`), end = Date.parse(`${to}T00:00:00Z`); t <= end && out.length < 800; t += 86400000) {
    const date = new Date(t).toISOString().slice(0, 10);
    out.push(byDate.get(date) || { date, [dataKey]: 0 });
  }
  return out;
}

export default function TimeSeriesChart({
  data,
  dataKey = 'page_views',
  color = 'var(--chart-5)',
  fill = 'var(--chart-1)',
  range,
  emptyText = 'No data for this period',
}) {
  const ct = useChartTheme();
  const series = fillDailyGaps(data, dataKey, range);

  if (!series.length || series.every((d) => !Number(d[dataKey]))) {
    return (
      <div className="empty-state">
        <p>{emptyText}</p>
      </div>
    );
  }

  return (
    <div className="chart-container">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={series} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={ct.grid} />
          <XAxis
            dataKey="date"
            tick={{ fontSize: 11, fill: ct.axis }}
            tickFormatter={(val) => {
              if (val.includes(' ')) return val.split(' ')[1]; // hourly
              const d = new Date(val + 'T00:00:00');
              return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
            }}
          />
          <YAxis tick={{ fontSize: 11, fill: ct.axis }} width={40} />
          <Tooltip
            contentStyle={{
              background: ct.tooltipBg,
              border: `1px solid ${ct.tooltipBorder}`,
              borderRadius: 0,
              fontSize: 13,
              color: ct.tooltipText,
              boxShadow: ct.tooltipShadow,
            }}
          />
          <Area
            type="monotone"
            dataKey={dataKey}
            stroke={color}
            fill={fill}
            fillOpacity={0.85}
            strokeWidth={2}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
