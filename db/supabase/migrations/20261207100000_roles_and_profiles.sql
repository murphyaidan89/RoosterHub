-- M0: roles and profiles.
-- The four roles live in the database and row-level security enforces them.
-- M1 adds the full data model on top of these helpers.

create type public.app_role as enum ('leadership', 'employee', 'freelance', 'client');
create type public.actor_type as enum ('person', 'agent');

-- One row per person who can sign in. The role here is the only source of
-- truth for permissions; the app never trusts a role sent from the browser.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null,
  full_name text not null check (length(trim(full_name)) > 0),
  email text not null unique,
  title text,
  -- Display name of a client user's company. M1 replaces this with a
  -- client_id foreign key to public.clients.
  company text,
  active boolean not null default true,
  -- Freelancer logins close automatically (14 days after their last job).
  access_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id),
  updated_by uuid references auth.users (id),
  actor_type public.actor_type not null default 'person'
);

comment on table public.profiles is 'People who can sign in, with their role. Drives row-level security everywhere.';

-- ---------------------------------------------------------------------------
-- Helpers used by every RLS policy. SECURITY DEFINER so they can read
-- profiles without recursing through profiles' own policies.
-- ---------------------------------------------------------------------------

create function public.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid()
    and p.active
    and (p.access_expires_at is null or p.access_expires_at > now())
$$;

create function public.is_leadership()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_app_role() = 'leadership', false)
$$;

create function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_app_role() in ('leadership', 'employee'), false)
$$;

revoke all on function public.current_app_role() from public;
revoke all on function public.is_leadership() from public;
revoke all on function public.is_staff() from public;
grant execute on function public.current_app_role() to authenticated;
grant execute on function public.is_leadership() to authenticated;
grant execute on function public.is_staff() to authenticated;

-- ---------------------------------------------------------------------------
-- Audit columns: every record carries who changed it and when.
-- ---------------------------------------------------------------------------

create function public.set_audit_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  if tg_op = 'INSERT' then
    new.created_at := coalesce(new.created_at, now());
    new.created_by := coalesce(new.created_by, auth.uid());
  else
    new.created_at := old.created_at;
    new.created_by := old.created_by;
  end if;
  return new;
end;
$$;

create trigger profiles_audit
before insert or update on public.profiles
for each row execute function public.set_audit_columns();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.profiles force row level security;

-- Everyone can read their own profile.
create policy "profiles: read own"
on public.profiles for select
to authenticated
using (id = auth.uid());

-- Staff can see other staff (team directory). Leadership sees everyone.
-- Freelancers and clients never see anyone else's profile.
create policy "profiles: staff read staff"
on public.profiles for select
to authenticated
using (
  public.is_leadership()
  or (public.is_staff() and role in ('leadership', 'employee'))
);

-- Only Leadership & Ops can create, change or remove people (and roles).
create policy "profiles: leadership insert"
on public.profiles for insert
to authenticated
with check (public.is_leadership());

create policy "profiles: leadership update"
on public.profiles for update
to authenticated
using (public.is_leadership())
with check (public.is_leadership());

create policy "profiles: leadership delete"
on public.profiles for delete
to authenticated
using (public.is_leadership());

revoke all on public.profiles from anon;
grant select, insert, update, delete on public.profiles to authenticated;
