-- Run once in the Supabase SQL editor.
-- "Click to edit" text changes for any page of the site. Made in edit mode (open /admin_texts → "Visi puslapiai").
-- path = page path like "/career_test", or "*" for every page.

create table if not exists public.site_text_edits (
  id          uuid primary key default gen_random_uuid(),
  path        text not null,
  original    text not null,   -- the text as written in the code (whitespace collapsed)
  replacement text not null,   -- what visitors see instead
  updated_at  timestamptz not null default now(),
  unique (path, original)
);

-- Everything goes through the API routes with the service role key
alter table public.site_text_edits enable row level security;
