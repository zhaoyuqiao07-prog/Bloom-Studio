-- BLOOM STUDIO — Supabase schema
-- Run this in the Supabase SQL editor before configuring SUPABASE_URL and
-- SUPABASE_SERVICE_ROLE_KEY. The server accesses this table only through the
-- service-role key (never expose that key to the browser).

create table if not exists public.bouquets (
  id text primary key,
  created_at timestamptz not null default now(),
  data jsonb not null
);

-- Public gift pages are read by the Express server with the service-role key.
-- Row Level Security is enabled so the anon/public API key cannot read or write
-- bouquets directly. No public policies are created on purpose.
alter table public.bouquets enable row level security;

create index if not exists bouquets_created_at_idx on public.bouquets (created_at desc);

-- Optional: verify the JSON shape expected by the app.
-- data = {
--   "bouquet_id": "...",
--   "created_at": "...",
--   "bouquet_size": "classic",
--   "flowers": [...],
--   "flower_positions": {...},
--   "flower_rotations": {...},
--   "flower_scales": {...},
--   "flower_colors": {...},
--   "wrapping_paper": {"type": "blush", "color": "#EAC8D5"},
--   "ribbon": {"type": "satin", "color": "#E7A3B5"},
--   "message": "...",
--   "language": "en",
--   "share_url": "https://your-domain/gift/...",
--   "occasion": "birthday",
--   "message_provider": "deepseek"
-- }
