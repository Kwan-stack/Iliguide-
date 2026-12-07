-- W14-4 / S4: Reports counted only non-expired bookings and hid expired ones.
-- Append an expired_booking_count column (new columns must be last for CREATE OR REPLACE VIEW).
create or replace view public.site_visit_daily_metrics with (security_invoker = true) as
select b.site_id, sl.slot_date as report_date,
  count(*) filter (where b.booking_status <> 'expired')::bigint as booking_count,
  count(*) filter (where b.booking_status = 'awaiting_payment')::bigint as pending_booking_count,
  count(*) filter (where b.booking_status = 'confirmed')::bigint as confirmed_booking_count,
  count(*) filter (where b.booking_status = 'cancelled')::bigint as cancelled_booking_count,
  coalesce(sum(b.visitor_count) filter (where b.booking_source = 'online'
    and b.booking_status in ('confirmed', 'completed') and b.payment_status in ('paid', 'not_required')), 0)::bigint as expected_visitor_count,
  coalesce(sum(b.adult_count) filter (where b.booking_source = 'online'
    and b.booking_status in ('confirmed', 'completed') and b.payment_status in ('paid', 'not_required')), 0)::bigint as adult_count,
  coalesce(sum(b.child_count) filter (where b.booking_source = 'online'
    and b.booking_status in ('confirmed', 'completed') and b.payment_status in ('paid', 'not_required')), 0)::bigint as child_count,
  coalesce(sum(a.entered_count) filter (where b.booking_source = 'online'
    and b.booking_status in ('confirmed', 'completed') and b.payment_status in ('paid', 'not_required')), 0)::bigint as checked_in_visitor_count,
  count(*) filter (where b.booking_status = 'expired')::bigint as expired_booking_count
from public.bookings b
join public.site_slots sl on sl.id = b.slot_id
left join lateral (
  select coalesce(sum(al.visitor_count) filter (where al.action = 'entry' and al.counts_toward_occupancy), 0)::bigint as entered_count
  from public.attendance_logs al where al.booking_id = b.id
) a on true
group by b.site_id, sl.slot_date;
