/** Readable labels for CSV exports (W18-G8). */
export function checkInStatusLabel(status: string | null | undefined): string {
  if (status === 'checked_out') return 'Checked out';
  if (status === 'checked_in') return 'Checked in';
  if (status === 'not_checked_in') return 'Not checked in';
  return status ? String(status).replace(/_/g, ' ') : '';
}

type MetricRow = Record<string, any>;

/** Report CSV rows with readable headers and the destination name instead of its UUID. */
export function reportCsvRows(rows: MetricRow[], gatekeeper: boolean, siteName: (id: string) => string): Array<Record<string, string | number>> {
  return rows.map((row): Record<string, string | number> => gatekeeper
    ? {
      Date: row.report_date, Destination: siteName(row.site_id), Reservations: Number(row.booking_count ?? 0),
      'Expected visitors': Number(row.expected_visitor_count ?? 0), 'Checked in': Number(row.checked_in_visitor_count ?? 0),
      Adults: Number(row.adult_count ?? 0), Children: Number(row.child_count ?? 0),
      Awaiting: Number(row.pending_booking_count ?? 0), Confirmed: Number(row.confirmed_booking_count ?? 0),
      Cancelled: Number(row.cancelled_booking_count ?? 0), Expired: Number(row.expired_booking_count ?? 0),
    }
    : {
      Date: row.report_date, Destination: siteName(row.site_id), Visitors: Number(row.visitor_count ?? 0),
      'Online bookings': Number(row.online_count ?? 0), 'Walk-ins': Number(row.walk_in_count ?? 0),
    });
}
