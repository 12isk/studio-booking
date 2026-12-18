-- Manual payment account: what the guest is told to pay with, and how long the hold lasts.
alter table public.payment_accounts
  add column manual_instructions jsonb,
  add column hold_minutes smallint check (hold_minutes between 5 and 2880);

alter table public.payment_accounts add constraint manual_needs_instructions check (
  provider <> 'manual'
  or (jsonb_typeof(manual_instructions) = 'array'
      and jsonb_array_length(manual_instructions) between 1 and 5
      and hold_minutes between 60 and 2880)
);

-- Owners save their manual payment settings; the account counts as connected once it has instructions.
create or replace function public.set_manual_payment_account(p_studio uuid, p_instructions jsonb, p_hold_minutes int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_owner(p_studio) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.payment_accounts
    (studio_id, provider, manual_instructions, hold_minutes, charges_enabled, details_submitted, last_checked_at)
  values (p_studio, 'manual', p_instructions, p_hold_minutes, true, true, now())
  on conflict (studio_id, provider) do update
    set manual_instructions = excluded.manual_instructions,
        hold_minutes        = excluded.hold_minutes,
        charges_enabled     = true,
        details_submitted   = true,
        last_checked_at     = now();
end $$;
revoke all on function public.set_manual_payment_account(uuid, jsonb, int) from public, anon;
grant execute on function public.set_manual_payment_account(uuid, jsonb, int) to authenticated;
