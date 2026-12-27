-- Custom domains: the platform admin adds and removes a studio's own address, and it is logged. The server alone
-- marks it as working (verified_at) after asking the address itself; until then nobody can open it (domains_public_read).
alter table public.admin_log drop constraint admin_log_action_check;
alter table public.admin_log add constraint admin_log_action_check check (action in
  ('visit','suspend','reopen','create_code','cancel_code','set_price','mark_paid','auto_suspend','auto_reopen','add_domain','remove_domain'));

create function public.admin_add_domain(p_studio uuid, p_hostname text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_check();
  insert into public.studio_domains (hostname, studio_id) values (p_hostname, p_studio) on conflict do nothing;
  if not found then raise exception 'domain_taken'; end if;
  insert into public.admin_log (admin_id, studio_id, action, detail) values ((select auth.uid()), p_studio, 'add_domain', p_hostname);
end $$;

create function public.admin_remove_domain(p_studio uuid, p_hostname text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_check();
  delete from public.studio_domains where studio_id = p_studio and hostname = p_hostname;
  if not found then raise exception 'domain_missing'; end if;
  insert into public.admin_log (admin_id, studio_id, action, detail) values ((select auth.uid()), p_studio, 'remove_domain', p_hostname);
end $$;

revoke all on function public.admin_add_domain(uuid, text), public.admin_remove_domain(uuid, text) from public, anon;
grant execute on function public.admin_add_domain(uuid, text), public.admin_remove_domain(uuid, text) to authenticated;
