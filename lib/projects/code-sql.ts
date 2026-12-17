/**
 * The database side of project codes (see lib/projects/code.ts), shared by the
 * generated schema (scripts/gen-schema.ts) and the patch for existing
 * databases, so both say exactly the same thing. Safe to run more than once.
 */
export const PROJECT_CODE_SQL = `create or replace function public.new_project_code()
returns text
language plpgsql
set search_path = ''
as $$
declare
  candidate text;
begin
  -- 9,000 possible codes: try random ones until a free one turns up.
  for attempt in 1..200 loop
    candidate := 'M-' || (1000 + floor(random() * 9000))::int::text;
    if not exists (select 1 from public.projects where code = candidate) then
      return candidate;
    end if;
  end loop;
  raise exception 'No free project code found. Ask for codes to be made longer.';
end;
$$;

-- A project gets its code when it's made and keeps it: a code someone tries to
-- clear is put back. Leadership can still correct one (guard_columns).
create or replace function public.set_project_code()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.code is null then
    new.code := old.code;
  end if;
  if new.code is null or btrim(new.code) = '' then
    new.code := public.new_project_code();
  end if;
  return new;
end;
$$;

drop trigger if exists projects_code on public."projects";
create trigger projects_code before insert or update on public."projects" for each row execute function public.set_project_code();
create unique index if not exists projects_code_key on public."projects" ("code");`;
