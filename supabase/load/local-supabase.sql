-- The parts of Supabase our migrations and SQL tests need, for a plain Postgres 17 on this computer. Never run it on Supabase.
do $$ declare r text; begin
  foreach r in array array['anon nologin', 'authenticated nologin', 'service_role nologin bypassrls', 'supabase_auth_admin nologin'] loop
    if not exists (select 1 from pg_roles where rolname = split_part(r, ' ', 1)) then execute 'create role ' || r; end if;
  end loop;
end $$;
create schema extensions; create schema auth; create schema storage; create schema vault; create schema net; create schema cron;
create extension pgcrypto schema extensions; create extension "uuid-ossp" schema extensions; create extension pg_stat_statements schema extensions;
create table auth.users(id uuid primary key default gen_random_uuid(), email text, aud text, role text, raw_user_meta_data jsonb, raw_app_meta_data jsonb, email_confirmed_at timestamptz, last_sign_in_at timestamptz, created_at timestamptz default now(), updated_at timestamptz default now());
create type auth.factor_status as enum ('unverified', 'verified');
create type auth.factor_type as enum ('totp', 'webauthn', 'phone');
create table auth.mfa_factors(id uuid primary key default gen_random_uuid(), user_id uuid, status auth.factor_status, factor_type auth.factor_type, created_at timestamptz default now(), updated_at timestamptz default now(), last_challenged_at timestamptz);
create table auth.mfa_challenges(id uuid primary key default gen_random_uuid(), factor_id uuid, created_at timestamptz default now(), verified_at timestamptz);
create table auth.webauthn_credentials(id uuid primary key default gen_random_uuid(), user_id uuid, credential_id bytea, public_key bytea, created_at timestamptz default now());
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt()->>'sub','')::uuid $$;
create function auth.role() returns text language sql stable as $$ select auth.jwt()->>'role' $$;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid default gen_random_uuid(), bucket_id text, name text, owner uuid); alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
create table vault.decrypted_secrets(name text, decrypted_secret text);
create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as $$ select 0::bigint $$;
create table cron.job(jobid bigint generated always as identity, jobname text, schedule text, command text);
create function cron.schedule(text,text,text) returns bigint language sql as $$ insert into cron.job(jobname,schedule,command) values($1,$2,$3) returning jobid $$;
create function cron.unschedule(text) returns boolean language sql as $$ delete from cron.job where jobname=$1 returning true $$;
grant usage on schema public, auth, extensions, storage to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
