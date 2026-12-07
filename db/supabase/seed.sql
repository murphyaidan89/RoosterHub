-- Sign-ins for the hub's starting team (lib/db/seed.ts → People). Fictional
-- people only; the .example domain can never receive email.
-- Password for all of them: DEMO_USER_PASSWORD in .env.example (default
-- rooster-demo). The rest of the records come from Admin → Workspace →
-- "Restore starting records", which uses the service key (hub_reseed).
-- Safe to re-run: these people are removed first (profiles cascade).

delete from auth.users where id in (
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000002',
  '00000000-0000-4000-8000-000000000003',
  '00000000-0000-4000-8000-000000000004',
  '10000000-0000-4000-8000-000000000011',
  '10000000-0000-4000-8000-000000000012',
  '10000000-0000-4000-8000-000000000013',
  '10000000-0000-4000-8000-000000000014',
  '10000000-0000-4000-8000-000000000015',
  '10000000-0000-4000-8000-000000000021'
);

with people (id, email, role, full_name, title, company, team, phone, client_id, weekly_hours, two_factor) as (
  values
    ('00000000-0000-4000-8000-000000000001'::uuid, 'niamh.gallagher@rooster.example', 'leadership'::public.app_role, 'Niamh Gallagher', 'Managing Director', null::text, 'Leadership'::text, '+353 1 555 0101'::text, null::text, 37.5::float8, true),
    ('00000000-0000-4000-8000-000000000002'::uuid, 'cian.doyle@rooster.example', 'employee'::public.app_role, 'Cian Doyle', 'Producer', null::text, 'Production'::text, '+353 87 555 0102'::text, null::text, 37.5::float8, true),
    ('00000000-0000-4000-8000-000000000003'::uuid, 'tom.ashworth@crew.example', 'freelance'::public.app_role, 'Tom Ashworth', 'Camera Operator · Freelance', null::text, null::text, null::text, null::text, 37.5::float8, false),
    ('00000000-0000-4000-8000-000000000004'::uuid, 'aoife.brennan@kilbrannagh.example', 'client'::public.app_role, 'Aoife Brennan', 'Marketing Manager', 'Kilbrannagh Golf & Country Club'::text, null::text, null::text, 'cl-kilbrannagh'::text, 37.5::float8, false),
    ('10000000-0000-4000-8000-000000000011'::uuid, 'sinead.walsh@rooster.example', 'employee'::public.app_role, 'Sinéad Walsh', 'Senior Producer', null::text, 'Production'::text, '+353 87 555 0111'::text, null::text, 37.5::float8, true),
    ('10000000-0000-4000-8000-000000000012'::uuid, 'darragh.kenny@rooster.example', 'employee'::public.app_role, 'Darragh Kenny', 'Editor', null::text, 'Post'::text, '+353 87 555 0112'::text, null::text, 37.5::float8, true),
    ('10000000-0000-4000-8000-000000000013'::uuid, 'orla.hegarty@rooster.example', 'employee'::public.app_role, 'Orla Hegarty', 'Editor & Colourist', null::text, 'Post'::text, '+353 87 555 0113'::text, null::text, 30::float8, true),
    ('10000000-0000-4000-8000-000000000014'::uuid, 'ruairi.byrne@rooster.example', 'leadership'::public.app_role, 'Ruairí Byrne', 'Operations & Finance Lead', null::text, 'Leadership'::text, '+353 87 555 0114'::text, null::text, 37.5::float8, true),
    ('10000000-0000-4000-8000-000000000015'::uuid, 'fiona.clarke@rooster.example', 'employee'::public.app_role, 'Fiona Clarke', 'Creative Lead', null::text, 'Creative'::text, '+353 87 555 0115'::text, null::text, 37.5::float8, true),
    ('10000000-0000-4000-8000-000000000021'::uuid, 'conor@ballyfanelinks.example', 'client'::public.app_role, 'Conor Mulvihill', 'General Manager', 'Ballyfane Links'::text, null::text, null::text, 'cl-ballyfane'::text, 37.5::float8, false)
),
new_users as (
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  )
  select
    '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email,
    extensions.crypt(coalesce(nullif(current_setting('hub.password', true), ''), 'rooster-demo'), extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', full_name), now(), now(),
    '', '', '', ''
  from people
  returning id, email
),
new_identities as (
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  select gen_random_uuid(), id, id::text, jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
         'email', now(), now(), now()
  from new_users
  returning user_id
)
insert into public.profiles (id, role, full_name, email, title, company, team, phone, client_id, weekly_hours, two_factor, created_by, updated_by, actor_type)
select d.id, d.role, d.full_name, d.email, d.title, d.company, d.team, d.phone, d.client_id, d.weekly_hours, d.two_factor, null, null, 'person'
from people d
join new_identities i on i.user_id = d.id;
