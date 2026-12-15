-- Dawai Dost: one row per QR code (one per approved prescription).
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run.
create table if not exists public.qr_links (
  token       text primary key check (token ~ '^[A-Za-z0-9]{16,32}$'),
  plan_id     text not null,
  review_id   text,
  url         text not null,
  created_at  timestamptz not null default now(),
  revoked     boolean not null default false
);

-- Row Level Security on, with no policies: browsers (anon key) can neither read nor list QR ids.
-- Only the backend, using the service-role key from .env, reads and writes this table.
alter table public.qr_links enable row level security;

-- To withdraw a QR (the patient link then answers 410):
-- update public.qr_links set revoked = true where token = '<token>';

-- Approved plans, so QR stickers keep working after the server restarts or is redeployed.
-- plan = the patient view (no text); approved = the pharmacist record (medicine names).
create table if not exists public.plans (
  plan_id     text primary key references public.qr_links(token),
  plan        jsonb not null,
  approved    jsonb not null,
  created_at  timestamptz not null default now()
);
alter table public.plans enable row level security;
