-- Adds project links (New Project and the project page: docs, references,
-- decks, assets) to a database set up before 16/12/2026 09:00.
-- Paste the whole file into Supabase → SQL Editor → New query and press Run once.
-- Safe to run more than once. Copied from the generated migration (npm run db:schema).

begin;

create table if not exists public."project_links" (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  updated_by uuid,
  actor_type public.actor_type not null default 'person',
  "project_id" text not null,
  "label" text not null,
  "url" text not null,
  "kind" text not null
);
comment on table public."project_links" is 'Project link';

alter table public."project_links" drop constraint if exists project_links_project_id_fkey;
alter table public."project_links" add foreign key ("project_id") references public."projects" (id) on delete cascade deferrable initially immediate;
create index if not exists project_links_project_id_idx on public."project_links" ("project_id");

drop trigger if exists project_links_audit on public."project_links";
drop trigger if exists project_links_guard on public."project_links";
drop trigger if exists project_links_activity on public."project_links";
create trigger project_links_audit before insert or update on public."project_links" for each row execute function public.set_audit_columns();
create trigger project_links_guard before update on public."project_links" for each row execute function public.guard_columns('', '');
create trigger project_links_activity after insert or update or delete on public."project_links" for each row execute function public.log_activity('projectLinks', 'Project link', 'label');

drop policy if exists "project_links: read" on public."project_links";
drop policy if exists "project_links: add" on public."project_links";
drop policy if exists "project_links: change" on public."project_links";
drop policy if exists "project_links: remove" on public."project_links";
alter table public."project_links" enable row level security;
create policy "project_links: read" on public."project_links" for select to authenticated using (public.is_staff());
create policy "project_links: add" on public."project_links" for insert to authenticated with check (public.is_staff());
create policy "project_links: change" on public."project_links" for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy "project_links: remove" on public."project_links" for delete to authenticated using (public.is_staff());
revoke all on public."project_links" from anon;
grant select, insert, update, delete on public."project_links" to authenticated;
grant all on public."project_links" to service_role;

create or replace function public.hub_reseed(payload jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  tables text[] := array['staff_rates', 'clients', 'contacts', 'leads', 'estimates', 'estimate_lines', 'rate_card', 'packages', 'package_prices', 'case_studies', 'pitches', 'projects', 'project_financials', 'budget_lines', 'tasks', 'check_ins', 'briefs', 'decks', 'deck_sections', 'shots', 'locations', 'shoot_days', 'weather_checks', 'call_sheets', 'call_sheet_confirmations', 'offload_logs', 'incidents', 'equipment', 'kit_bookings', 'crew', 'crew_rates', 'crew_availability', 'crew_bookings', 'crew_searches', 'crew_search_results', 'suppliers', 'deliverables', 'review_rounds', 'review_comments', 'footage_clips', 'licences', 'invoices', 'billing_milestones', 'freelancer_invoices', 'purchase_orders', 'expenses', 'usage_buyouts', 'contracts', 'client_feedback', 'time_entries', 'leave', 'project_links', 'assignments', 'knowledge_docs', 'email_threads', 'agent_runs', 'agent_settings', 'custom_agents', 'approvals', 'notifications', 'activity_log', 'comments', 'saved_views', 'custom_options', 'backups', 'integrations', 'restore_tests'];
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
