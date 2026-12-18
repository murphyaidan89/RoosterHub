-- Archived projects, "final" budget lines for truer forecasts, and e-signature
-- requests, for a database set up before 18/12/2026.
--
-- Paste the whole file into Supabase → SQL Editor → New query and press Run once.
-- Safe to run more than once. Copied from the generated migration (npm run db:schema).

begin;

alter table public."projects" add column if not exists "archived_at" timestamptz;
alter table public."budget_lines" add column if not exists "final" boolean;

create table if not exists public."signature_requests" (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  updated_by uuid,
  actor_type public.actor_type not null default 'person',
  "project_id" text,
  "client_id" text,
  "crew_id" text,
  "kind" text not null,
  "title" text not null,
  "signer_name" text not null,
  "signer_email" text not null,
  "document_url" text,
  "status" text not null,
  "token" text not null,
  "provider" text not null,
  "external_id" text,
  "sent_at" timestamptz,
  "viewed_at" timestamptz,
  "signed_at" timestamptz,
  "signed_name" text,
  "signer_ip" text,
  "note" text
);
comment on table public."signature_requests" is 'Signature request';

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.signature_requests'::regclass and contype = 'f') then
    alter table public."signature_requests" add foreign key ("project_id") references public."projects" (id) on delete set null deferrable initially immediate;
    alter table public."signature_requests" add foreign key ("client_id") references public."clients" (id) on delete set null deferrable initially immediate;
    alter table public."signature_requests" add foreign key ("crew_id") references public."crew" (id) on delete set null deferrable initially immediate;
  end if;
end $$;
create index if not exists signature_requests_project_id_idx on public."signature_requests" ("project_id");
create index if not exists signature_requests_client_id_idx on public."signature_requests" ("client_id");
create index if not exists signature_requests_crew_id_idx on public."signature_requests" ("crew_id");
drop trigger if exists signature_requests_audit on public."signature_requests";
create trigger signature_requests_audit before insert or update on public."signature_requests" for each row execute function public.set_audit_columns();
drop trigger if exists signature_requests_guard on public."signature_requests";
create trigger signature_requests_guard before update on public."signature_requests" for each row execute function public.guard_columns('', '');
drop trigger if exists signature_requests_activity on public."signature_requests";
create trigger signature_requests_activity after insert or update or delete on public."signature_requests" for each row execute function public.log_activity('signatureRequests', 'Signature request', 'title');
alter table public."signature_requests" enable row level security;
drop policy if exists "signature_requests: read" on public."signature_requests";
create policy "signature_requests: read" on public."signature_requests" for select to authenticated using (public.is_staff());
drop policy if exists "signature_requests: add" on public."signature_requests";
create policy "signature_requests: add" on public."signature_requests" for insert to authenticated with check (public.is_staff());
drop policy if exists "signature_requests: change" on public."signature_requests";
create policy "signature_requests: change" on public."signature_requests" for update to authenticated using (public.is_staff()) with check (public.is_staff());
drop policy if exists "signature_requests: remove" on public."signature_requests";
create policy "signature_requests: remove" on public."signature_requests" for delete to authenticated using (public.is_staff());
revoke all on public."signature_requests" from anon;
grant select, insert, update, delete on public."signature_requests" to authenticated;
grant all on public."signature_requests" to service_role;

create or replace function public.hub_reseed(payload jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  tables text[] := array['staff_rates', 'clients', 'contacts', 'leads', 'estimates', 'estimate_lines', 'rate_card', 'packages', 'package_prices', 'case_studies', 'pitches', 'projects', 'project_financials', 'budget_lines', 'tasks', 'check_ins', 'briefs', 'decks', 'deck_sections', 'shots', 'locations', 'shoot_days', 'weather_checks', 'call_sheets', 'call_sheet_confirmations', 'offload_logs', 'incidents', 'equipment', 'kit_bookings', 'crew', 'crew_rates', 'crew_availability', 'crew_bookings', 'crew_searches', 'crew_search_results', 'suppliers', 'deliverables', 'review_rounds', 'review_comments', 'footage_clips', 'licences', 'invoices', 'billing_milestones', 'freelancer_invoices', 'purchase_orders', 'expenses', 'usage_buyouts', 'contracts', 'client_feedback', 'time_entries', 'leave', 'project_links', 'project_files', 'signature_requests', 'call_sheet_templates', 'assignments', 'knowledge_docs', 'email_threads', 'agent_runs', 'agent_settings', 'custom_agents', 'approvals', 'notifications', 'activity_log', 'comments', 'saved_views', 'custom_options', 'backups', 'integrations', 'restore_tests'];
  tbl text;
begin
  set constraints all deferred;
  perform set_config('hub.skip_activity', 'on', true);
  -- "where true": Supabase's API refuses a DELETE without a WHERE clause (safeupdate).
  foreach tbl in array tables loop
    execute format('delete from public.%I where true', tbl);
  end loop;
  foreach tbl in array tables loop
    if payload ? tbl then
      execute format('insert into public.%I select * from jsonb_populate_recordset(null::public.%I, $1)', tbl, tbl)
      using payload -> tbl;
    end if;
  end loop;
  perform set_config('hub.skip_activity', 'off', true);
end;
$$;
revoke all on function public.hub_reseed(jsonb) from public, anon, authenticated;
grant execute on function public.hub_reseed(jsonb) to service_role;

commit;

-- Ask the API to see the new columns and table straight away.
notify pgrst, 'reload schema';
