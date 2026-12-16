-- Adds call sheet templates and call sheet PDFs (Production → Call sheets,
-- Files & links on each project) to a database set up before 16/12/2026 13:00.
-- Paste the whole file into Supabase → SQL Editor → New query and press Run once.
-- Safe to run more than once. Copied from the generated migration (npm run db:schema).

begin;

create table if not exists public."project_files" (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  updated_by uuid,
  actor_type public.actor_type not null default 'person',
  "project_id" text not null,
  "label" text not null,
  "file_name" text not null,
  "file_path" text not null,
  "content_type" text not null,
  "size_bytes" integer not null,
  "kind" text not null,
  "call_sheet_id" text
);
comment on table public."project_files" is 'Project file';

alter table public."project_files" drop constraint if exists project_files_project_id_fkey;
alter table public."project_files" add foreign key ("project_id") references public."projects" (id) on delete cascade deferrable initially immediate;
alter table public."project_files" drop constraint if exists project_files_call_sheet_id_fkey;
alter table public."project_files" add foreign key ("call_sheet_id") references public."call_sheets" (id) on delete set null deferrable initially immediate;
create index if not exists project_files_project_id_idx on public."project_files" ("project_id");
create index if not exists project_files_call_sheet_id_idx on public."project_files" ("call_sheet_id");
drop trigger if exists project_files_audit on public."project_files";
drop trigger if exists project_files_guard on public."project_files";
drop trigger if exists project_files_activity on public."project_files";
create trigger project_files_audit before insert or update on public."project_files" for each row execute function public.set_audit_columns();
create trigger project_files_guard before update on public."project_files" for each row execute function public.guard_columns('', '');
create trigger project_files_activity after insert or update or delete on public."project_files" for each row execute function public.log_activity('projectFiles', 'Project file', 'label');
drop policy if exists "project_files: read" on public."project_files";
drop policy if exists "project_files: add" on public."project_files";
drop policy if exists "project_files: change" on public."project_files";
drop policy if exists "project_files: remove" on public."project_files";
alter table public."project_files" enable row level security;
create policy "project_files: read" on public."project_files" for select to authenticated using (public.is_staff());
create policy "project_files: add" on public."project_files" for insert to authenticated with check (public.is_staff());
create policy "project_files: change" on public."project_files" for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "project_files: remove" on public."project_files" for delete to authenticated using (public.is_staff());
revoke all on public."project_files" from anon;
grant select, insert, update, delete on public."project_files" to authenticated;
grant all on public."project_files" to service_role;

create table if not exists public."call_sheet_templates" (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  updated_by uuid,
  actor_type public.actor_type not null default 'person',
  "name" text not null,
  "file_name" text not null,
  "file_path" text not null,
  "fields" text[] not null,
  "is_default" boolean not null
);
comment on table public."call_sheet_templates" is 'Call sheet template';

drop trigger if exists call_sheet_templates_audit on public."call_sheet_templates";
drop trigger if exists call_sheet_templates_guard on public."call_sheet_templates";
drop trigger if exists call_sheet_templates_activity on public."call_sheet_templates";
create trigger call_sheet_templates_audit before insert or update on public."call_sheet_templates" for each row execute function public.set_audit_columns();
create trigger call_sheet_templates_guard before update on public."call_sheet_templates" for each row execute function public.guard_columns('', '');
create trigger call_sheet_templates_activity after insert or update or delete on public."call_sheet_templates" for each row execute function public.log_activity('callSheetTemplates', 'Call sheet template', 'name');
drop policy if exists "call_sheet_templates: read" on public."call_sheet_templates";
drop policy if exists "call_sheet_templates: add" on public."call_sheet_templates";
drop policy if exists "call_sheet_templates: change" on public."call_sheet_templates";
drop policy if exists "call_sheet_templates: remove" on public."call_sheet_templates";
alter table public."call_sheet_templates" enable row level security;
create policy "call_sheet_templates: read" on public."call_sheet_templates" for select to authenticated using (public.is_staff());
create policy "call_sheet_templates: add" on public."call_sheet_templates" for insert to authenticated with check (public.is_staff());
create policy "call_sheet_templates: change" on public."call_sheet_templates" for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "call_sheet_templates: remove" on public."call_sheet_templates" for delete to authenticated using (public.is_staff());
revoke all on public."call_sheet_templates" from anon;
grant select, insert, update, delete on public."call_sheet_templates" to authenticated;
grant all on public."call_sheet_templates" to service_role;

create or replace function public.hub_reseed(payload jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  tables text[] := array['staff_rates', 'clients', 'contacts', 'leads', 'estimates', 'estimate_lines', 'rate_card', 'packages', 'package_prices', 'case_studies', 'pitches', 'projects', 'project_financials', 'budget_lines', 'tasks', 'check_ins', 'briefs', 'decks', 'deck_sections', 'shots', 'locations', 'shoot_days', 'weather_checks', 'call_sheets', 'call_sheet_confirmations', 'offload_logs', 'incidents', 'equipment', 'kit_bookings', 'crew', 'crew_rates', 'crew_availability', 'crew_bookings', 'crew_searches', 'crew_search_results', 'suppliers', 'deliverables', 'review_rounds', 'review_comments', 'footage_clips', 'licences', 'invoices', 'billing_milestones', 'freelancer_invoices', 'purchase_orders', 'expenses', 'usage_buyouts', 'contracts', 'client_feedback', 'time_entries', 'leave', 'project_links', 'project_files', 'call_sheet_templates', 'assignments', 'knowledge_docs', 'email_threads', 'agent_runs', 'agent_settings', 'custom_agents', 'approvals', 'notifications', 'activity_log', 'comments', 'saved_views', 'custom_options', 'backups', 'integrations', 'restore_tests'];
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

-- Private file storage for call sheet templates and PDFs (integrations/storage).
-- Only the server reaches it, with the service key, after checking permissions.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit)
    values ('hub-files', 'hub-files', false, 10485760)
    on conflict (id) do nothing;
  end if;
end;
$$;

commit;
