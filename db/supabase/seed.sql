-- Demo sign-ins (docs/demo-setup.md → Demo logins). Fictional people only;
-- the .example domain is reserved and can never receive email.
-- Password for all four: rooster-demo (DEMO_USER_PASSWORD in .env.example).
-- M1 extends this file with the full demo data set. Safe to re-run: the demo
-- users are removed first (profiles and identities cascade).

delete from auth.users where id in (
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000002',
  '00000000-0000-4000-8000-000000000003',
  '00000000-0000-4000-8000-000000000004'
);

with demo_users (id, email, role, full_name, title, company) as (
  values
    ('00000000-0000-4000-8000-000000000001'::uuid, 'niamh.gallagher@rooster.example', 'leadership'::public.app_role, 'Niamh Gallagher', 'Managing Director', null),
    ('00000000-0000-4000-8000-000000000002'::uuid, 'cian.doyle@rooster.example', 'employee'::public.app_role, 'Cian Doyle', 'Producer', null),
    ('00000000-0000-4000-8000-000000000003'::uuid, 'tom.ashworth@crew.example', 'freelance'::public.app_role, 'Tom Ashworth', 'Camera Operator · Freelance', null),
    ('00000000-0000-4000-8000-000000000004'::uuid, 'aoife.brennan@kilbrannagh.example', 'client'::public.app_role, 'Aoife Brennan', 'Marketing Manager', 'Kilbrannagh Golf & Country Club')
),
new_users as (
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  )
  select
    '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email,
    extensions.crypt('rooster-demo', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', full_name), now(), now(),
    '', '', '', ''
  from demo_users
  returning id, email
),
new_identities as (
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  select gen_random_uuid(), id, id::text, jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
         'email', now(), now(), now()
  from new_users
  returning user_id
)
insert into public.profiles (id, role, full_name, email, title, company, created_by, updated_by, actor_type)
select d.id, d.role, d.full_name, d.email, d.title, d.company, null, null, 'person'
from demo_users d
join new_identities i on i.user_id = d.id;
