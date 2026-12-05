-- CareHandover schema (PLAN.md §6). Run once in the Supabase SQL editor.
-- Safe to re-run: every statement is idempotent.
-- The app reads and writes only from server code with the secret key, which bypasses RLS.
-- RLS is enabled with NO policies, so the public (anon/publishable) key can read nothing.

create table if not exists patient (
  id bigint generated always as identity primary key,
  name text not null,
  age int,
  sex text,
  caregiver_name text,
  caregiver_relation text,
  synthetic boolean not null default true
);

create table if not exists provider (
  id bigint generated always as identity primary key,
  name text not null,
  kind text not null check (kind in ('hospital', 'clinic', 'lab', 'specialist'))
);

create table if not exists visit (
  id bigint generated always as identity primary key,
  patient_id bigint not null references patient on delete cascade,
  provider_id bigint references provider,
  date date,
  kind text,
  note text,
  upcoming boolean not null default false
);

create table if not exists document (
  id bigint generated always as identity primary key,
  patient_id bigint not null references patient on delete cascade,
  visit_id bigint references visit on delete set null,
  storage_path text,
  sha256 text,
  mime text,
  pages int,
  doc_type text,
  doc_date date,
  provider_text text,
  legibility text,
  status text not null default 'uploaded'
    check (status in ('uploaded', 'reading', 'ready', 'failed')),
  transcript jsonb,          -- [{ "page": 1, "transcript": "..." }]
  summary text,
  cached boolean not null default false,
  error text,
  created_at timestamptz not null default now()
);

create table if not exists fact (
  id bigint generated always as identity primary key,
  document_id bigint not null references document on delete cascade,
  visit_id bigint references visit on delete set null,
  category text not null check (category in (
    'diagnosis', 'medication', 'lab_result', 'allergy', 'procedure',
    'vital', 'follow_up', 'care_advice', 'event')),
  name text not null,
  normalized_name text,
  value text,
  unit text,
  dose text,
  frequency text,
  status text check (status in ('started', 'continued', 'changed', 'stopped', 'mentioned')),
  reference_range text,
  lab_flag text check (lab_flag in ('H', 'L')),
  fact_date date,
  page int,
  quote text,
  verified boolean not null default false,
  legible boolean not null default true,
  caregiver_check text check (caregiver_check in ('ok', 'wrong'))
);

create table if not exists brief (
  id bigint generated always as identity primary key,
  patient_id bigint not null references patient on delete cascade,
  care_moment text not null,
  specialty text,
  content jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists share (
  id bigint generated always as identity primary key,
  brief_id bigint not null references brief on delete cascade,
  token text not null unique,
  scopes jsonb not null,     -- ["medication","diagnosis","lab_result","allergy","discharge_summary", ...]
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists access_log (
  id bigint generated always as identity primary key,
  share_id bigint not null references share on delete cascade,
  at timestamptz not null default now(),
  event text not null check (event in ('viewed', 'opened_source', 'asked', 'requested')),
  detail text,
  user_agent_short text
);

create table if not exists clinician_request (
  id bigint generated always as identity primary key,
  share_id bigint not null references share on delete cascade,
  text text not null,
  created_at timestamptz not null default now(),
  seen_at timestamptz
);

create table if not exists extraction_cache (
  sha256 text primary key,
  result jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists caregiver_note (   -- Could (PLAN.md item 15)
  id bigint generated always as identity primary key,
  patient_id bigint not null references patient on delete cascade,
  original_text text not null,
  language text,
  english_text text,
  created_at timestamptz not null default now()
);

create index if not exists visit_patient_idx on visit (patient_id, date);
create index if not exists document_visit_idx on document (visit_id);
create index if not exists fact_document_idx on fact (document_id);
create index if not exists fact_visit_idx on fact (visit_id);
create index if not exists access_log_share_idx on access_log (share_id, at);

alter table patient enable row level security;
alter table provider enable row level security;
alter table visit enable row level security;
alter table document enable row level security;
alter table fact enable row level security;
alter table brief enable row level security;
alter table share enable row level security;
alter table access_log enable row level security;
alter table clinician_request enable row level security;
alter table extraction_cache enable row level security;
alter table caregiver_note enable row level security;

-- Private Storage bucket for scans and PDFs (10 MB, images and PDF only).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('records', 'records', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
on conflict (id) do nothing;
