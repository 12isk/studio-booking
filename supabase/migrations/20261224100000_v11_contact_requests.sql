-- Counts the landing page's contact form, for its daily cap. Holds no personal data: the request itself is
-- only emailed to the platform. No studio_id: these visitors have no studio yet.
create table public.contact_requests (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);
create index on public.contact_requests (created_at);

-- RLS on with no policy, and no grants: the API roles can't reach this table at all.
alter table public.contact_requests enable row level security;
revoke all on public.contact_requests from public, anon, authenticated;
grant all on public.contact_requests to service_role;
