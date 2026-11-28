interface Env {
  DB: D1Database;
  SLACK_WEBHOOK_URL: string;
}

interface RsvpMetrics {
  total_invites: number;
  submitted_invites: number;
  pending_invites: number;
  attending_people: number;
  declined_people: number;
  pending_people: number;
  replies_last_7d: number;
}

const londonTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const metricsQuery = `
  SELECT
    (SELECT COUNT(*) FROM invites) AS total_invites,
    (SELECT COUNT(*) FROM invites WHERE status = 'submitted') AS submitted_invites,
    (SELECT COUNT(*) FROM invites WHERE status = 'pending') AS pending_invites,
    (SELECT COUNT(*) FROM rsvp_attendees WHERE attendance_status = 'attending') AS attending_people,
    (SELECT COUNT(*) FROM rsvp_attendees WHERE attendance_status = 'not_attending') AS declined_people,
    (SELECT COUNT(*) FROM invite_people p JOIN invites i ON i.id = p.invite_id
      WHERE i.status = 'pending') AS pending_people,
    (SELECT COUNT(*) FROM rsvps
      WHERE julianday(created_at) > julianday(?1) - 7
        AND julianday(created_at) <= julianday(?1)) AS replies_last_7d
`;

function formatReport(metrics: RsvpMetrics) {
  const responseRate = metrics.total_invites
    ? (100 * metrics.submitted_invites / metrics.total_invites).toFixed(1)
    : '0.0';

  return [
    '*Weekly wedding RSVP update*',
    `*Response rate* · ${responseRate}% (${metrics.submitted_invites} of ${metrics.total_invites} invitations)`,
    `*Attendance* · ${metrics.attending_people} coming, ${metrics.declined_people} declined, ${metrics.pending_people} awaiting a reply`,
    `*Invitations awaiting a reply* · ${metrics.pending_invites}`,
    `*New replies in the past 7 days* · ${metrics.replies_last_7d}`,
  ].join('\n');
}

export default {
  async scheduled(event: { scheduledTime: number }, env: Env) {
    // Cloudflare triggers use UTC. Only one of the two times is 09:00 in London.
    if (londonTime.format(event.scheduledTime) !== '09:00') return;

    if (!env.SLACK_WEBHOOK_URL) {
      throw new Error('The RSVP report requires a Slack webhook secret.');
    }

    const result = await env.DB.prepare(metricsQuery)
      .bind(new Date(event.scheduledTime).toISOString())
      .all<RsvpMetrics>();
    const metrics = result.results?.[0];

    if (!result.success || !metrics) {
      throw new Error('Could not read production RSVP metrics.');
    }

    const response = await fetch(env.SLACK_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ text: formatReport(metrics) }),
    });

    if (!response.ok) {
      throw new Error(`Slack rejected the RSVP report (HTTP ${response.status}).`);
    }
  },
};
