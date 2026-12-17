-- Turns on the line-by-line budget sheet (project → Budget tab) for a
-- database set up before 17/12/2026: units, time and rate on each budget
-- line, and the production fee and insurance percentages per project.
-- Paste the whole file into Supabase → SQL Editor → New query and press Run once.
-- Safe to run more than once. Matches the generated migration (npm run db:schema).

begin;

alter table public."budget_lines"
  add column if not exists "sort_order" integer,
  add column if not exists "units" double precision,
  add column if not exists "unit_label" text,
  add column if not exists "time" double precision,
  add column if not exists "time_label" text,
  add column if not exists "rate_cents" bigint,
  add column if not exists "rate_currency" text,
  add column if not exists "notes" text;

alter table public."project_financials"
  add column if not exists "fee_pct" double precision,
  add column if not exists "insurance_pct" double precision;

-- Budget lines now sit in production-budget sections. Older lines move across:
-- crew → Production crew, kit → Equipment (post, travel and licence keep their names).
update public."budget_lines" set category = 'production' where category = 'crew';
update public."budget_lines" set category = 'equipment' where category = 'kit';

commit;

-- Ask the API to see the new columns straight away.
notify pgrst, 'reload schema';
