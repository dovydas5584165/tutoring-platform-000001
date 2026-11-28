-- Run once in the Supabase SQL editor.
-- "Click to edit" text changes for any page of the site. Made in edit mode (open /admin_texts → "Visi puslapiai").
-- path = page path like "/career_test", or "*" for every page.

create table if not exists public.site_text_edits (
  id          uuid primary key default gen_random_uuid(),
  path        text not null,
  original    text not null,   -- the text as written in the code (whitespace collapsed)
  replacement text not null,   -- what visitors see instead
  occurrence  integer not null default 0, -- which one if the text repeats on the page: 1 = first, 2 = second...; 0 = all
  updated_at  timestamptz not null default now(),
  unique (path, original, occurrence)
);

-- Upgrade for tables created before `occurrence` existed (safe to run again)
alter table public.site_text_edits add column if not exists occurrence integer not null default 0;
alter table public.site_text_edits drop constraint if exists site_text_edits_path_original_key;
do $$ begin
  alter table public.site_text_edits add constraint site_text_edits_path_original_occurrence_key unique (path, original, occurrence);
exception when duplicate_table or duplicate_object then null;
end $$;
notify pgrst, 'reload schema';

-- Everything goes through the API routes with the service role key
alter table public.site_text_edits enable row level security;
