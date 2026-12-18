-- One photo per room, in the studio's folder of the public branding bucket.
-- rooms.photo_path exists since v1 (unused until now). RLS: rooms_owner_write already lets
-- owners update their rooms; branding_owner_write lets them upload under <studio_id>/.
alter table public.rooms
  add constraint rooms_photo_path_own_folder check (photo_path is null or photo_path like studio_id::text || '/room-%');
