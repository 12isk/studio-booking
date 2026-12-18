-- Studio public page: an ordered photo gallery (paths in the public branding bucket).
-- RLS: covered by the existing studios policies (public read of live studios, owner update)
-- and by branding_owner_write (owners write under branding/<studio_id>/...).

-- CHECK constraints can't hold subqueries, so the per-element rule lives in an immutable function.
create or replace function public.paths_in_studio_folder(paths text[], studio uuid) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(bool_and(p like studio::text || '/gallery-%'), true) from unnest(paths) as p
$$;

alter table public.studios
  add column gallery_paths text[] not null default '{}';

alter table public.studios
  add constraint studios_gallery_size check (cardinality(gallery_paths) <= 12),
  add constraint studios_gallery_own_folder check (public.paths_in_studio_folder(gallery_paths, id));
