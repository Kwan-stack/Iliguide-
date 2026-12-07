-- W22-G2: tell the visitor when a PWD ID is rejected.
-- Already applied to project xiyybsijpdrrkufwphuv (stored there as version 20261207112501).
-- Replaces public.review_pwd_verification; only the notification block at the end is new.
create or replace function public.review_pwd_verification(p_verification_id uuid, p_status text, p_reason text default null)
returns void language plpgsql security definer set search_path to '' as $function$
declare
  v_record public.reservation_pwd_verifications%rowtype;
  v_booking public.bookings%rowtype;
  v_visitor public.reservation_visitors%rowtype;
  v_settings public.site_settings%rowtype;
  v_surcharge numeric(12,2) := 0;
  v_notice text;
begin
  if auth.uid() is null or p_status not in ('verified', 'rejected')
    or (p_status = 'rejected' and length(trim(coalesce(p_reason, ''))) not between 2 and 300) then
    raise exception 'Enter a valid verification decision and rejection reason';
  end if;
  select * into v_record from public.reservation_pwd_verifications where id = p_verification_id for update;
  if not found or not (private.can_manage_site(v_record.site_id) or private.user_has_site_role(v_record.site_id, 'gatekeeper')) then
    raise exception 'You are not authorized to verify PWD documents for this destination';
  end if;
  if v_record.verification_status <> 'pending_verification' then
    raise exception 'This PWD record has already been reviewed';
  end if;
  if p_status = 'rejected' then
    select * into v_booking from public.bookings where id = v_record.booking_id for update;
    if v_booking.payment_status = 'paid' or exists (
      select 1 from public.payments where booking_id = v_booking.id and payment_status = 'paid'
    ) then
      raise exception 'PWD claims must be reviewed before payment collection';
    end if;
    if v_booking.booking_status in ('awaiting_payment', 'confirmed') then
      if v_booking.payment_status = 'pending_verification' or exists (
        select 1 from public.payments where booking_id = v_booking.id and payment_status = 'pending_verification'
      ) then
        raise exception 'Review the PWD claim before reviewing submitted payment proof';
      end if;
      select * into v_visitor from public.reservation_visitors where id = v_record.reservation_visitor_id;
      select * into v_settings from public.site_settings where site_id = v_record.site_id;
      if not found or v_settings.pwd_discount_percent <= 0 then
        raise exception 'Configured PWD pricing is unavailable for this reservation';
      end if;
      v_surcharge := round(
        case when v_visitor.visitor_type = 'child' then v_settings.child_fee else v_settings.adult_fee end
        * v_settings.pwd_discount_percent / 100, 2
      );
      if v_surcharge > 0 then
        update public.bookings set total_amount = total_amount + v_surcharge where id = v_booking.id;
        update public.payments set amount = amount + v_surcharge
          where booking_id = v_booking.id and provider = 'manual' and payment_status in ('pending', 'rejected');
      end if;
    end if;
  end if;
  update public.reservation_pwd_verifications set verification_status = p_status,
    verified_by = auth.uid(), verified_at = now(), review_reason = case when p_status = 'rejected' then trim(p_reason) else null end
  where id = p_verification_id and verification_status = 'pending_verification';
  if not found then raise exception 'This PWD record has already been reviewed'; end if;
  if p_status = 'rejected' then
    select * into v_booking from public.bookings where id = v_record.booking_id;
    if found and v_booking.visitor_id is not null then
      v_notice := 'The PWD ID submitted for ' || coalesce(nullif(trim(v_visitor.full_name), ''), 'one of your visitors')
        || ' on reservation ' || v_booking.booking_reference || ' was not accepted. Reason: ' || trim(p_reason)
        || '. The PWD discount no longer applies, so the amount due is now ' || to_char(v_booking.total_amount, 'FM999,999,990.00')
        || ' PHP. Please check your reservation.';
      insert into public.notifications(user_id, booking_id, title, message, notification_type)
      values (v_booking.visitor_id, v_booking.id, 'PWD ID not accepted', left(v_notice, 2000), 'pwd_verification_rejected');
    end if;
  end if;
end $function$;
