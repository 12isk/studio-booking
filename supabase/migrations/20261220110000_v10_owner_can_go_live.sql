-- An owner could never put a studio online: before-update triggers run in name order, so studios_go_live
-- filled went_live_at first and studios_owner_guard then refused it as an owner's change.
-- The guard now runs first and judges only what the owner sent. Keep its name sorted before studios_go_live.
alter trigger studios_owner_guard on public.studios rename to studios_a_owner_guard;
