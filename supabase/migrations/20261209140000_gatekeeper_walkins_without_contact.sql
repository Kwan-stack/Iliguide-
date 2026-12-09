do $$
declare
  v_constraint record;
begin
  for v_constraint in
    select conname
    from pg_constraint
    where conrelid = 'public.bookings'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%visitor_email%'
      and pg_get_constraintdef(oid) ilike '%visitor_phone%'
  loop
    execute format('alter table public.bookings drop constraint %I', v_constraint.conname);
  end loop;
end
$$;

alter table public.bookings
  drop constraint if exists bookings_contact_required_for_online;

alter table public.bookings
  add constraint bookings_contact_required_for_online
  check (booking_source = 'walk_in' or visitor_email is not null or visitor_phone is not null);

create or replace function private.register_walk_in(
  p_site_id uuid, p_slot_id uuid, p_name text, p_adult_count integer,
  p_child_count integer, p_pwd_count integer, p_email text, p_phone text
)
returns table (booking_id uuid, booking_reference text, total_amount numeric, guest_access_token text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_slot public.site_slots%rowtype;
  v_site public.tourism_sites%rowtype;
  v_settings public.site_settings%rowtype;
  v_booked integer;
  v_total numeric(12,2);
  v_access_token text := encode(extensions.gen_random_bytes(32), 'hex');
  v_booking_id uuid := gen_random_uuid();
  v_reference text := 'ILG-' || upper(encode(extensions.gen_random_bytes(8), 'hex'));
begin
  if private.current_role() is distinct from 'gatekeeper'
     or not private.user_has_site_role(p_site_id, 'gatekeeper') then
    raise exception 'Gatekeeper access denied';
  end if;
  if nullif(trim(p_name), '') is null or p_adult_count is null or p_adult_count < 1
     or p_child_count is null or p_child_count < 0 or p_pwd_count is null or p_pwd_count < 0
     or p_pwd_count > p_adult_count + p_child_count then
    raise exception 'Enter the visitor details and a valid party size';
  end if;
  select * into v_slot from public.site_slots s
  where s.id = p_slot_id and s.site_id = p_site_id and s.status = 'open' for update;
  if not found then raise exception 'This time slot is unavailable'; end if;
  select * into v_site from public.tourism_sites t where t.id = p_site_id and t.status = 'published';
  if not found then raise exception 'This site is not accepting walk-ins'; end if;
  select * into v_settings from public.site_settings ss where ss.site_id = p_site_id;
  if not found then raise exception 'Site fees are not configured'; end if;
  if p_adult_count + p_child_count > v_settings.max_per_booking then raise exception 'Party size exceeds site limit'; end if;
  if v_slot.slot_date <> (now() at time zone v_site.timezone)::date then raise exception 'Walk-in slot must be for today'; end if;
  if (now() at time zone v_site.timezone)::time < v_slot.starts_at
     or (now() at time zone v_site.timezone)::time >= v_slot.ends_at then
    raise exception 'Walk-in registration is available only during the selected time slot';
  end if;
  if exists (
    select 1 from public.site_closures c
    where c.site_id = p_site_id and v_slot.slot_date between c.starts_on and c.ends_on
      and (c.starts_at is null or (c.starts_at < v_slot.ends_at and c.ends_at > v_slot.starts_at))
  ) then raise exception 'The site is closed during this slot'; end if;
  if p_pwd_count > 0 and (v_settings.pwd_discount_percent <= 0 or v_settings.adult_fee <> v_settings.child_fee) then
    raise exception 'PWD discount is not configured for this destination';
  end if;
  v_total := v_settings.adult_fee * p_adult_count + v_settings.child_fee * p_child_count
    - round(v_settings.adult_fee * v_settings.pwd_discount_percent / 100 * p_pwd_count, 2);
  select coalesce(sum(b.visitor_count), 0)::integer into v_booked
  from public.bookings b
  where b.slot_id = v_slot.id
    and (b.booking_status = 'confirmed'
      or (b.booking_status = 'awaiting_payment' and b.hold_expires_at > now()));
  if v_booked + p_adult_count + p_child_count > v_slot.capacity then raise exception 'No capacity remains'; end if;

  insert into public.bookings(
    id, booking_reference, site_id, slot_id, visitor_name, visitor_email, visitor_phone,
    adult_count, child_count, pwd_count, total_amount, payment_status, booking_status,
    booking_source, created_by
  ) values (
    v_booking_id, v_reference, p_site_id, v_slot.id, trim(p_name),
    nullif(lower(trim(p_email)), ''), nullif(trim(p_phone), ''),
    p_adult_count, p_child_count, p_pwd_count, v_total, 'not_required', 'confirmed',
    'walk_in', (select auth.uid())
  );
  insert into public.booking_access_tokens(booking_id, token_hash)
  values (v_booking_id, extensions.digest(convert_to(v_access_token, 'UTF8'), 'sha256'));
  return query select v_booking_id, v_reference, v_total, v_access_token;
end
$$;
