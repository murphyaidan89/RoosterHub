-- Adds the custom agents table (Admin → Agents → Add AI agent) to a database
-- that was set up before 16/12/2026. Paste the whole file into the Supabase SQL
-- editor and press Run once. Safe to run on a fresh database too: it skips
-- anything already there. Copied from the generated migration (npm run db:schema).

begin;

create table if not exists public."custom_agents" (
  id text primary key default gen_random_uuid()::text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  updated_by uuid,
  actor_type public.actor_type not null default 'person',
  "agent_key" text not null,
  "name" text not null,
  "purpose" text not null,
  "prompt" text not null,
  "model" text not null,
  "level" integer not null,
  "tools" text[] not null,
  "touches_money_or_messages" boolean not null,
  "monthly_budget_cents" bigint not null,
  "monthly_budget_currency" text not null,
  "owner" text not null
);
comment on table public."custom_agents" is 'Custom agent';

drop trigger if exists custom_agents_audit on public."custom_agents";
drop trigger if exists custom_agents_guard on public."custom_agents";
drop trigger if exists custom_agents_activity on public."custom_agents";
create trigger custom_agents_audit before insert or update on public."custom_agents" for each row execute function public.set_audit_columns();
create trigger custom_agents_guard before update on public."custom_agents" for each row execute function public.guard_columns('', '');
create trigger custom_agents_activity after insert or update or delete on public."custom_agents" for each row execute function public.log_activity('customAgents', 'Custom agent', 'name');

drop policy if exists "custom_agents: read" on public."custom_agents";
drop policy if exists "custom_agents: add" on public."custom_agents";
drop policy if exists "custom_agents: change" on public."custom_agents";
drop policy if exists "custom_agents: remove" on public."custom_agents";
alter table public."custom_agents" enable row level security;
create policy "custom_agents: read" on public."custom_agents" for select to authenticated using (public.is_leadership());
create policy "custom_agents: add" on public."custom_agents" for insert to authenticated with check (public.is_leadership());
create policy "custom_agents: change" on public."custom_agents" for update to authenticated using (public.is_leadership()) with check (public.is_leadership());
create policy "custom_agents: remove" on public."custom_agents" for delete to authenticated using (public.is_leadership());
revoke all on public."custom_agents" from anon;
grant select, insert, update, delete on public."custom_agents" to authenticated;
grant all on public."custom_agents" to service_role;

-- Keep custom agents' history out of Employee view, like the other agent tables.
drop policy if exists "activity_log: read" on public."activity_log";
create policy "activity_log: read" on public."activity_log" for select to authenticated using (public.is_leadership() or (public.is_staff() and record_table not in ('staffRates', 'leads', 'estimateLines', 'rateCard', 'packagePrices', 'caseStudies', 'pitches', 'projectFinancials', 'budgetLines', 'crewRates', 'billingMilestones', 'purchaseOrders', 'usageBuyouts', 'contracts', 'clientFeedback', 'agentRuns', 'agentSettings', 'customAgents', 'backups', 'integrations', 'restoreTests')));
drop policy if exists "comments: read" on public."comments";
create policy "comments: read" on public."comments" for select to authenticated using (public.is_leadership() or (public.is_staff() and record_table not in ('staffRates', 'leads', 'estimateLines', 'rateCard', 'packagePrices', 'caseStudies', 'pitches', 'projectFinancials', 'budgetLines', 'crewRates', 'billingMilestones', 'purchaseOrders', 'usageBuyouts', 'contracts', 'clientFeedback', 'agentRuns', 'agentSettings', 'customAgents', 'backups', 'integrations', 'restoreTests', 'invoices')) or (public.is_client() and audience = 'client' and project_id is not null and public.can_see_project(project_id)));

commit;
