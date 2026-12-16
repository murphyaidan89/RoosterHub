-- Fixes "Restore starting records" on Supabase ("DELETE requires a WHERE clause").
-- Paste the whole file into Supabase → SQL Editor → New query and press Run once.
-- Safe to run more than once. Copied from the generated migration (npm run db:schema).

create or replace function public.hub_reseed(payload jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  tables text[] := array['staff_rates', 'clients', 'contacts', 'leads', 'estimates', 'estimate_lines', 'rate_card', 'packages', 'package_prices', 'case_studies', 'pitches', 'projects', 'project_financials', 'budget_lines', 'tasks', 'check_ins', 'briefs', 'decks', 'deck_sections', 'shots', 'locations', 'shoot_days', 'weather_checks', 'call_sheets', 'call_sheet_confirmations', 'offload_logs', 'incidents', 'equipment', 'kit_bookings', 'crew', 'crew_rates', 'crew_availability', 'crew_bookings', 'crew_searches', 'crew_search_results', 'suppliers', 'deliverables', 'review_rounds', 'review_comments', 'footage_clips', 'licences', 'invoices', 'billing_milestones', 'freelancer_invoices', 'purchase_orders', 'expenses', 'usage_buyouts', 'contracts', 'client_feedback', 'time_entries', 'leave', 'assignments', 'knowledge_docs', 'email_threads', 'agent_runs', 'agent_settings', 'custom_agents', 'approvals', 'notifications', 'activity_log', 'comments', 'saved_views', 'custom_options', 'backups', 'integrations', 'restore_tests'];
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
