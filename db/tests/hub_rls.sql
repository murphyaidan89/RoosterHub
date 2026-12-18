-- Permission tests for the whole hub (CLAUDE.md rule 1). Run with
-- `npm run test:db` against a database with the migrations, seed.sql and the
-- starting records loaded. Each block signs in as one person the way Supabase
-- sets auth.uid() and checks what row-level security lets them see and do.
-- Everything runs in a transaction that is rolled back at the end.

\set ON_ERROR_STOP on
begin;

create or replace function pg_temp.sign_in_as(user_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', user_id::text, true);
  execute 'set local role authenticated';
end;
$$;

create or replace function pg_temp.assert(condition boolean, message text) returns void language plpgsql as $$
begin
  if not coalesce(condition, false) then
    raise exception 'FAILED: %', message;
  end if;
  raise notice 'ok - %', message;
end;
$$;

-- True when a statement is refused or changes nothing.
create or replace function pg_temp.blocked(statement text) returns boolean language plpgsql as $$
declare
  changed integer;
begin
  begin
    execute statement;
    get diagnostics changed = row_count;
  exception when others then
    return true;
  end;
  return changed = 0;
end;
$$;

grant execute on all functions in schema pg_temp to authenticated;

-- People -------------------------------------------------------------------
select pg_temp.sign_in_as('00000000-0000-4000-8000-000000000001');
select pg_temp.assert((select count(*) from public.profiles) = 10, 'leadership sees everyone');
select pg_temp.assert((select count(*) from public.project_financials) > 0, 'leadership sees budgets and margins');
select pg_temp.assert((select count(*) from public.crew_rates) > 0, 'leadership sees crew day rates');
insert into public.custom_agents (agent_key, name, purpose, prompt, model, level, tools, touches_money_or_messages, monthly_budget_cents, monthly_budget_currency, owner) values ('custom-test', 'Test agent', 'Tests', 'Do the test.', 'xai:grok-4', 1, '{hub.read}', false, 100, 'EUR', 'Leadership & Ops');
select pg_temp.assert((select count(*) from public.custom_agents where agent_key = 'custom-test') = 1, 'leadership can add an AI agent');
reset role;

-- Employee: production side only -----------------------------------------
select pg_temp.sign_in_as('00000000-0000-4000-8000-000000000002');
select pg_temp.assert(not exists (select 1 from public.profiles where role in ('freelance', 'client')), 'employee cannot see freelancer or client profiles');
select pg_temp.assert((select count(*) from public.crew_rates) = 0, 'employee sees no crew day rates');
select pg_temp.assert((select count(*) from public.rate_card) = 0, 'employee sees no rate card');
select pg_temp.assert((select count(*) from public.staff_rates) = 0, 'employee sees no staff rates');
select pg_temp.assert((select count(*) from public.estimates) = 0, 'employee sees no estimates');
select pg_temp.assert((select count(*) from public.estimate_lines) = 0, 'employee sees no estimate costs');
select pg_temp.assert((select count(*) from public.project_financials) = 0, 'employee sees no budgets or margins');
select pg_temp.assert((select count(*) from public.budget_lines) = 0, 'employee sees no budget lines');
select pg_temp.assert(pg_temp.blocked($$insert into public.custom_agents (agent_key, name, purpose, prompt, model, level, tools, touches_money_or_messages, monthly_budget_cents, monthly_budget_currency, owner) values ('custom-x', 'X', 'x', 'x', 'xai:grok-4', 1, '{}', false, 100, 'EUR', 'x')$$), 'employee cannot add an AI agent');
select pg_temp.assert((select count(*) from public.custom_agents) = 0, 'employee sees no AI agents');
select pg_temp.assert((select count(*) from public.invoices) = 0, 'employee sees no invoices');
select pg_temp.assert((select count(*) from public.leads) = 0, 'employee sees no sales pipeline');
select pg_temp.assert((select count(*) from public.projects) = 12, 'employee sees every project');
select pg_temp.assert(pg_temp.blocked($$insert into public.rate_card (item, category, unit, cost_cents, cost_currency, sell_cents, sell_currency, active) values ('x', 'crew', 'day', 1, 'EUR', 2, 'EUR', true)$$), 'employee cannot add to the rate card');
select pg_temp.assert(pg_temp.blocked($$update public.profiles set role = 'leadership' where id = '00000000-0000-4000-8000-000000000002'$$), 'employee cannot promote themselves');
select pg_temp.assert(not pg_temp.blocked($$update public.profiles set phone = '+353 87 000 0000' where id = '00000000-0000-4000-8000-000000000002'$$), 'employee can update their own phone');
select pg_temp.assert(not pg_temp.blocked($$update public.tasks set status = 'done' where id = 't-2'$$), 'employee can complete a task');
select pg_temp.assert(exists (select 1 from public.activity_log where record_table = 'tasks' and record_id = 't-2' and field = 'status' and actor_name = 'Cian Doyle'), 'the change is in the activity log with who made it');
select pg_temp.assert(pg_temp.blocked($$insert into public.activity_log (record_table, record_id, action, actor_name, summary) values ('tasks', 't-2', 'deleted', 'x', 'x')$$), 'nobody writes the activity log directly');
select pg_temp.assert(not pg_temp.blocked($$insert into public.custom_options (option_set, value, label, tone, position) values ('taskStatus', 'waiting_on_client', 'Waiting on client', 'warn', 0)$$), 'employee can add a status to a dropdown');
select pg_temp.assert(pg_temp.blocked($$insert into public.clients (name, kind, brands, billing_address, payment_terms_days, currency) values ('Quick Club', 'golf', '{}', '', 30, 'EUR')$$), 'employee cannot add a client from a dropdown');
select pg_temp.assert(not pg_temp.blocked($$insert into public.tasks (id, title, project_id, phase, status, priority, parent_id) values ('t-sub-test', 'Subtask', (select project_id from public.tasks where id = 't-2'), 'pre_production', 'todo', 'normal', 't-2')$$), 'employee can add a subtask');
select pg_temp.assert(not pg_temp.blocked($$delete from public.tasks where id = 't-sub-test'$$), 'employee can delete a task');
select pg_temp.assert(pg_temp.blocked($$delete from public.projects where id = (select project_id from public.tasks where id = 't-2')$$), 'employee cannot delete a project');
select pg_temp.assert(not pg_temp.blocked($$insert into public.call_sheet_templates (id, name, file_name, file_path, fields, is_default) values ('cst-test', 'Ours', 'ours.docx', 'templates/ours.docx', '{Call time}', true)$$), 'employee can upload a call sheet template');
select pg_temp.assert(not pg_temp.blocked($$insert into public.project_files (id, project_id, label, file_name, file_path, content_type, size_bytes, kind) values ('pf-test', 'pr-kil-summer', 'Call sheet v1', 'v1.pdf', 'call-sheets/v1.pdf', 'application/pdf', 100, 'call_sheet_pdf')$$), 'employee can file a call sheet PDF');
reset role;

-- Freelancer: own bookings, call sheets and shoot-day deck ----------------
select pg_temp.sign_in_as('00000000-0000-4000-8000-000000000003');
select pg_temp.assert((select count(*) from public.crew_rates) = 0, 'freelancer never sees a rate');
select pg_temp.assert((select count(*) from public.project_files) = 0, 'freelancer sees no project files');
select pg_temp.assert((select count(*) from public.call_sheet_templates) = 0, 'freelancer sees no call sheet templates');
select pg_temp.assert((select count(*) from public.project_financials) = 0, 'freelancer sees no budgets');
select pg_temp.assert(pg_temp.blocked($$insert into public.custom_options (option_set, value, label, tone, position) values ('taskStatus', 'x', 'X', 'neutral', 1)$$), 'freelancer cannot add dropdown options');
select pg_temp.assert(exists (select 1 from public.custom_options where value = 'waiting_on_client'), 'freelancer can read dropdown labels');
select pg_temp.assert((select count(*) from public.invoices) = 0, 'freelancer sees no client invoices');
select pg_temp.assert((select count(*) from public.estimates) = 0, 'freelancer sees no estimates');
select pg_temp.assert(not exists (select 1 from public.profiles where role in ('freelance', 'client') and id <> auth.uid()), 'freelancer sees no other portal users');
select pg_temp.assert(not exists (select 1 from public.crew_bookings b where b.crew_id <> 'cr-tom' and b.status <> 'confirmed'), 'freelancer sees only confirmed co-crew, never their holds');
select pg_temp.assert(not exists (select 1 from public.shoot_days s where not exists (select 1 from public.crew_bookings b where b.shoot_day_id = s.id and b.crew_id = 'cr-tom')), 'every shoot day a freelancer sees is one they are booked on');
select pg_temp.assert(not exists (select 1 from public.deck_sections where internal_only or not crew_visible), 'freelancer sees only the crew view of a deck');
select pg_temp.assert(not exists (select 1 from public.call_sheets where status <> 'sent'), 'freelancer sees only sent call sheets');
select pg_temp.assert(not exists (select 1 from public.freelancer_invoices where crew_id <> 'cr-tom'), 'freelancer sees only their own invoices');
select pg_temp.assert(not exists (select 1 from public.email_threads), 'freelancer sees no inbox');
select pg_temp.assert(not pg_temp.blocked($$update public.crew_bookings set status = 'confirmed' where id = 'cb-3'$$), 'freelancer can answer their own hold');
select pg_temp.assert(pg_temp.blocked($$update public.crew_bookings set role = 'Director' where id = 'cb-4'$$), 'freelancer cannot change anything else on a booking');
select pg_temp.assert(pg_temp.blocked($$update public.crew_bookings set status = 'released' where crew_id <> 'cr-tom'$$), 'freelancer cannot touch someone else''s booking');
reset role;

-- Client: their own company only ------------------------------------------
select pg_temp.sign_in_as('00000000-0000-4000-8000-000000000004');
select pg_temp.assert((select count(*) from public.projects) = 3, 'client sees their three projects');
select pg_temp.assert((select count(*) from public.project_files) = 0, 'client sees no project files');
select pg_temp.assert(pg_temp.blocked($$insert into public.call_sheet_templates (name, file_name, file_path, fields, is_default) values ('x', 'x', 'x', '{}', false)$$), 'client cannot add a call sheet template');
select pg_temp.assert(not exists (select 1 from public.projects where client_id <> 'cl-kilbrannagh'), 'client never sees another client''s project');
select pg_temp.assert((select count(*) from public.clients) = 1, 'client sees only their own company');
select pg_temp.assert(not exists (select 1 from public.invoices where client_id <> 'cl-kilbrannagh' or status = 'draft'), 'client sees only their own issued invoices');
select pg_temp.assert(not exists (select 1 from public.estimates where status = 'draft'), 'client never sees a draft estimate');
select pg_temp.assert((select count(*) from public.estimate_lines) = 0, 'client never sees estimate costs');
select pg_temp.assert((select count(*) from public.project_financials) = 0, 'client never sees margins');
select pg_temp.assert((select count(*) from public.crew) = 0, 'client sees no crew records');
select pg_temp.assert(not exists (select 1 from public.deck_sections where internal_only or not client_visible or status = 'ai_draft'), 'client sees only the client view of a deck');
select pg_temp.assert(not exists (select 1 from public.review_rounds where status = 'internal_review'), 'client never sees work still in internal review');
select pg_temp.assert(not exists (select 1 from public.comments where audience <> 'client'), 'client never sees internal notes');
select pg_temp.assert(not exists (select 1 from public.approvals), 'client sees no approval queue');
select pg_temp.assert(pg_temp.blocked($$update public.estimates set total_cents = 1 where client_id = 'cl-kilbrannagh'$$), 'client cannot change an estimate''s price');
select pg_temp.assert(pg_temp.blocked($$delete from public.projects$$), 'client cannot remove projects');
reset role;

select pg_temp.sign_in_as('10000000-0000-4000-8000-000000000021');
select pg_temp.assert(not exists (select 1 from public.projects where client_id = 'cl-kilbrannagh'), 'another client never sees Kilbrannagh');
select pg_temp.assert(not exists (select 1 from public.deliverables d join public.projects p on p.id = d.project_id where p.client_id <> 'cl-ballyfane'), 'another client sees only their own deliverables');
reset role;

-- Project codes and workspace settings -------------------------------------
select pg_temp.sign_in_as('00000000-0000-4000-8000-000000000001');
select pg_temp.assert((select count(*) = count(distinct code) and bool_and(code ~ '^M[0-9]{2}-[0-9]{4}$') from public.projects), 'every project has its own M##-#### code');
insert into public.projects (name, client_id, template, stage, start_date, end_date, next_milestone, review_rounds, rain_limit_pct, wind_limit_mph)
  values ('Code test', 'cl-kilbrannagh', 'golf', 'lead', current_date, current_date, 'x', 1, 60, 20);
select pg_temp.assert((select code ~ '^M[0-9]{2}-[0-9]{4}$' from public.projects where name = 'Code test'), 'a new project is given a code');
select pg_temp.assert((select count(distinct code) = count(*) from public.projects), 'the new code is not already in use');
update public.projects set code = null where name = 'Code test';
select pg_temp.assert((select code is not null from public.projects where name = 'Code test'), 'a code cannot be cleared');
insert into public.workspace_settings (key, value) values ('driveTemplate', '{}'::jsonb);
select pg_temp.assert((select count(*) from public.workspace_settings) = 1, 'leadership can save the folder template');
reset role;

select pg_temp.sign_in_as('00000000-0000-4000-8000-000000000002');
select pg_temp.assert(pg_temp.blocked($$update public.projects set code = 'M26-0000' where name = 'Code test'$$), 'employee cannot change a project code');
select pg_temp.assert((select count(*) from public.workspace_settings) = 1, 'employee can read the folder template');
select pg_temp.assert(pg_temp.blocked($$update public.workspace_settings set value = '{"x":1}'::jsonb$$), 'employee cannot change the folder template');
reset role;

select pg_temp.sign_in_as('00000000-0000-4000-8000-000000000004');
select pg_temp.assert((select count(*) from public.workspace_settings) = 0, 'client cannot see workspace settings');
select pg_temp.assert((select count(*) from public.signature_requests) = 0, 'client cannot see signature requests or their signing links');
reset role;

select pg_temp.sign_in_as('00000000-0000-4000-8000-000000000003');
select pg_temp.assert((select count(*) from public.signature_requests) = 0, 'freelancer cannot see signature requests');
reset role;

-- Signed out: nothing -----------------------------------------------------
set local role anon;
select pg_temp.assert(pg_temp.blocked($$select 1 from public.projects$$), 'signed-out visitors cannot read anything');
reset role;

rollback;
