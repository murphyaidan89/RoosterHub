-- Permission tests for profiles (M0). Run with `npm run test:db` against a
-- database that has the migrations and seed applied. Each block signs in as
-- one demo user (the way Supabase sets auth.uid()) and asserts what RLS lets
-- them see. Any failed assertion aborts with an error.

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

-- Leadership sees everyone.
select pg_temp.sign_in_as('00000000-0000-4000-8000-000000000001');
select pg_temp.assert((select count(*) from public.profiles) = 4, 'leadership sees all four profiles');
select pg_temp.assert(public.current_app_role() = 'leadership', 'leadership role resolves from the database');
reset role;

-- Employee sees staff only, never freelancers or clients.
select pg_temp.sign_in_as('00000000-0000-4000-8000-000000000002');
select pg_temp.assert((select count(*) from public.profiles) = 2, 'employee sees the two staff profiles');
select pg_temp.assert(
  not exists (select 1 from public.profiles where role in ('freelance', 'client')),
  'employee cannot see freelancer or client profiles'
);
update public.profiles set role = 'leadership' where id = '00000000-0000-4000-8000-000000000002';
select pg_temp.assert(
  (select role from public.profiles where id = '00000000-0000-4000-8000-000000000002') = 'employee',
  'employee cannot promote themselves'
);
reset role;

-- Freelancer sees only themselves.
select pg_temp.sign_in_as('00000000-0000-4000-8000-000000000003');
select pg_temp.assert((select count(*) from public.profiles) = 1, 'freelancer sees only their own profile');
select pg_temp.assert(
  (select id from public.profiles) = '00000000-0000-4000-8000-000000000003',
  'the one profile a freelancer sees is their own'
);
reset role;

-- Client sees only themselves.
select pg_temp.sign_in_as('00000000-0000-4000-8000-000000000004');
select pg_temp.assert((select count(*) from public.profiles) = 1, 'client sees only their own profile');
delete from public.profiles where id = '00000000-0000-4000-8000-000000000001';
reset role;
select pg_temp.assert(
  exists (select 1 from public.profiles where id = '00000000-0000-4000-8000-000000000001'),
  'client cannot delete anyone'
);

-- Expired freelancer access closes everything.
update public.profiles set access_expires_at = now() - interval '1 day'
where id = '00000000-0000-4000-8000-000000000003';
select pg_temp.sign_in_as('00000000-0000-4000-8000-000000000003');
select pg_temp.assert(public.current_app_role() is null, 'expired freelancer has no role');
select pg_temp.assert(not public.is_staff(), 'expired freelancer is not staff');
reset role;

-- Anonymous visitors see nothing.
set local role anon;
do $$
begin
  perform 1 from public.profiles;
  raise exception 'FAILED: anon could read profiles';
exception when insufficient_privilege then
  raise notice 'ok - anon cannot read profiles';
end;
$$;
reset role;

rollback;
