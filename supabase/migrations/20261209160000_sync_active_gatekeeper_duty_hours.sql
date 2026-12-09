create or replace function private.sync_gatekeeper_duty_schedule(
  p_site_id uuid, p_from_date date default null, p_through_date date default null, p_weekday smallint default null
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  with schedule as (
    select d.id, d.duty_date, site.timezone,
      coalesce(exception.is_closed, hours.is_closed, true) as is_closed,
      coalesce(exception.opens_at, hours.opens_at) as opens_at,
      coalesce(exception.closes_at, hours.closes_at) as closes_at,
      exists (
        select 1 from public.site_closures closure
        where closure.site_id = d.site_id and d.duty_date between closure.starts_on and closure.ends_on
          and (closure.starts_at is null or (closure.starts_at < coalesce(exception.closes_at, hours.closes_at)
            and closure.ends_at > coalesce(exception.opens_at, hours.opens_at)))
      ) as overlaps_closure
    from public.site_gatekeeper_duties d
    join public.tourism_sites site on site.id = d.site_id
    left join public.site_operating_exceptions exception on exception.site_id = d.site_id and exception.exception_date = d.duty_date
    left join public.site_operating_hours hours on hours.site_id = d.site_id and hours.weekday = extract(dow from d.duty_date)::smallint
    where d.site_id = p_site_id and d.status in ('scheduled', 'active')
      and d.duty_date >= (now() at time zone site.timezone)::date
      and d.shift_end_at > now()
      and (p_from_date is null or d.duty_date >= p_from_date)
      and (p_through_date is null or d.duty_date <= p_through_date)
      and (p_weekday is null or extract(dow from d.duty_date)::smallint = p_weekday)
  )
  update public.site_gatekeeper_duties d
  set status = case when schedule.is_closed or schedule.overlaps_closure then 'cancelled' else d.status end,
      change_reason = case when schedule.is_closed or schedule.overlaps_closure
        then 'Operating hours or closure changed' else 'Operating hours updated' end,
      shift_start_at = case when not schedule.is_closed and not schedule.overlaps_closure
        then (schedule.duty_date + schedule.opens_at) at time zone schedule.timezone else d.shift_start_at end,
      shift_end_at = case when not schedule.is_closed and not schedule.overlaps_closure
        then (schedule.duty_date + schedule.closes_at) at time zone schedule.timezone else d.shift_end_at end
  from schedule where d.id = schedule.id;
end
$$;
revoke all on function private.sync_gatekeeper_duty_schedule(uuid, date, date, smallint) from public, anon, authenticated, service_role;
