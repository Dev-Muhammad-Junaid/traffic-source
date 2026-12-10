import { classifyChannel } from './channels';

/**
 * Clicks and bookings for a Cal.com link product over a date range.
 * A rescheduled booking replaces the one it moved, so only bookings that are
 * not a reschedule count as new; their current status says if they still stand.
 */
export async function calReport(db, siteId, range, { limit = 50 } = {}) {
  const end = `${range.to} 23:59:59`;

  const clicks = await db
    .prepare(
      `SELECT referrer_domain, utm_source, utm_medium, COUNT(*) AS n
       FROM sessions WHERE site_id = ? AND started_at BETWEEN ? AND ?
       GROUP BY referrer_domain, utm_source, utm_medium`
    )
    .all(siteId, range.from, end);

  const bookings = await db
    .prepare(
      `SELECT uid, event_type, title, status, start_time, end_time, attendee_domain,
              rescheduled_from, session_id, utm_source, utm_medium, utm_campaign,
              referrer_domain, created_at
       FROM cal_bookings
       WHERE site_id = ? AND created_at BETWEEN ? AND ?
       ORDER BY created_at DESC`
    )
    .all(siteId, range.from, end);

  const byChannel = new Map();
  const bump = (name, key, n = 1) => {
    if (!byChannel.has(name)) byChannel.set(name, { channel: name, clicks: 0, bookings: 0 });
    byChannel.get(name)[key] += n;
  };

  let totalClicks = 0;
  for (const row of clicks) {
    totalClicks += row.n;
    bump(classifyChannel(row), 'clicks', row.n);
  }

  const newBookings = bookings.filter((b) => !b.rescheduled_from);
  let credited = 0;
  for (const b of newBookings) {
    if (b.session_id) credited += 1;
    bump(b.session_id ? classifyChannel(b) : 'Not from the short link', 'bookings');
  }

  const standing = newBookings.filter((b) => b.status === 'booked' || b.status === 'pending' || b.status === 'rescheduled').length;
  const cancelled = newBookings.filter((b) => b.status === 'cancelled' || b.status === 'rejected').length;

  return {
    totals: {
      clicks: totalClicks,
      bookings: newBookings.length,
      standing,
      cancelled,
      credited,
      bookingRate: totalClicks ? credited / totalClicks : null,
    },
    channels: [...byChannel.values()].sort((a, b) => b.bookings - a.bookings || b.clicks - a.clicks),
    recent: bookings.slice(0, limit).map((b) => ({
      uid: b.uid,
      eventType: b.event_type,
      title: b.title,
      status: b.status,
      startTime: b.start_time,
      attendeeDomain: b.attendee_domain,
      channel: b.session_id ? classifyChannel(b) : null,
      utmSource: b.utm_source,
      utmCampaign: b.utm_campaign,
      rescheduled: Boolean(b.rescheduled_from),
      createdAt: b.created_at,
    })),
  };
}

/** Bookings for the agent API: the last `days` days ending at `now`, or null for other kinds. */
export async function agentBookings(db, site, { days = 28, limit = 10, now } = {}) {
  if (site?.kind !== 'cal_link') return null;
  const end = now ? new Date(now) : new Date();
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  const range = { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
  const link = await db.prepare('SELECT slug, last_event_at, last_error FROM cal_links WHERE site_id = ?').get(site.id);
  const report = await calReport(db, site.id, range, { limit });
  return {
    range,
    connected: Boolean(link?.last_event_at),
    short_link: link ? `/go/${link.slug}` : null,
    totals: {
      link_clicks: report.totals.clicks,
      bookings: report.totals.bookings,
      still_on: report.totals.standing,
      cancelled: report.totals.cancelled,
      from_link_click: report.totals.credited,
      click_to_booking_rate: report.totals.bookingRate,
    },
    channels: report.channels,
    recent: report.recent.map((b) => ({
      start_time: b.startTime,
      event_type: b.eventType,
      status: b.status,
      channel: b.channel,
      utm_source: b.utmSource,
      utm_campaign: b.utmCampaign,
      attendee_domain: b.attendeeDomain,
      booked_at: b.createdAt,
    })),
  };
}
