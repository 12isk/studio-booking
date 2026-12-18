-- Studio public page: an optional cover photo and a short tagline written by the owner.
-- RLS: covered by the existing studios policies (public read of live studios, owner update)
-- and by branding_owner_write (owners write under branding/<studio_id>/...).

alter table public.studios
  add column cover_path text,
  add column tagline text;

alter table public.studios
  add constraint studios_tagline_len check (tagline is null or char_length(tagline) between 1 and 140),
  -- The path must sit in the studio's own folder of the branding bucket.
  add constraint studios_cover_path_own_folder check (cover_path is null or cover_path like id::text || '/%');

-- The branding bucket is public: keep uploads to images and a sane size.
update storage.buckets
   set file_size_limit = 5 * 1024 * 1024,
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
 where id = 'branding';

-- Demo copy for the seeded studio.
update public.studios set tagline = 'Enregistrement, mix et production au cœur d''Abidjan.'
 where slug = 'demo-abidjan' and tagline is null;
