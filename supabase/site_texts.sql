-- Run once in the Supabase SQL editor.
-- Edited website texts (home page). Edited on /admin_texts.
-- Only texts that were changed are stored; everything else uses the defaults in lib/siteTexts.ts.

create table if not exists public.site_texts (
  key        text primary key,          -- e.g. "hero.title", "faq.items" (see lib/siteTexts.ts)
  value      jsonb not null,            -- a string, or a list of objects for lists like the FAQ
  updated_at timestamptz not null default now()
);

-- Everything goes through the API routes with the service role key
alter table public.site_texts enable row level security;
