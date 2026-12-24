-- A studio's colour can be a gradient: primary_color -> brand_color_2, in the direction brand_angle (CSS degrees).
-- No second colour means a plain colour. The table's existing grants and policies cover both columns.
alter table public.studios
  add column brand_color_2 text check (brand_color_2 ~ '^#[0-9a-fA-F]{6}$'),
  add column brand_angle smallint not null default 135 check (brand_angle in (90, 135, 180));
