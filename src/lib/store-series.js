/**
 * Users per day, carried forward across days with no reading (store pages are
 * read once a day, so a missed day is not zero users). Starts at the first
 * reading, so the chart does not draw a drop from nothing.
 */
export function usersSeries(daily, range) {
  const known = daily.filter((d) => d.active_devices != null);
  if (!known.length) return { data: [], range };
  const byDate = new Map(known.map((d) => [d.date, d.active_devices]));
  const from = known[0].date;
  const out = [];
  let last = null;
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${range.to}T00:00:00Z`); t += 86400000) {
    const date = new Date(t).toISOString().slice(0, 10);
    if (byDate.has(date)) last = byDate.get(date);
    if (last != null) out.push({ date, users: last });
  }
  return { data: out, range: { ...range, from } };
}
