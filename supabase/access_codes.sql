-- Run once in the Supabase SQL editor.
-- Career test access codes for companies: each code works until expires_at
-- (and, if max_uses is set, for at most that many redemptions).
-- Create new codes on /admin_access_codes (needs ADMIN_SECRET env var).

create table if not exists public.access_codes (
  code        text primary key,               -- stored lowercase
  company     text not null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  active      boolean not null default true,  -- false = turned off early
  uses        integer not null default 0
);

-- Keeps the code that was hardcoded before working for one more month
insert into public.access_codes (code, company, expires_at)
values ('gruzdziai', 'Senas kodas (gruzdziai)', now() + interval '1 month')
on conflict (code) do nothing;

-- Only the API (service role key) touches this table
alter table public.access_codes enable row level security;

-- Optional attempt limit: a code stops working after max_uses redemptions (null = unlimited).
-- Safe to run again on an existing table.
alter table public.access_codes add column if not exists max_uses integer;
alter table public.access_codes drop constraint if exists access_codes_max_uses_positive;
alter table public.access_codes add constraint access_codes_max_uses_positive check (max_uses is null or max_uses > 0);
