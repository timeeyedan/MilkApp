-- Dummy test user for checking login (Owner role).
-- Run this once in the Supabase SQL Editor (Dashboard > SQL Editor > New query).
-- Creates a pre-confirmed auth user (bypasses email confirmation) plus the
-- matching row in public.users used by getUserProfile().
--
-- Login credentials after running:
--   email:    owner.test@milkapp.local
--   password: Test@1234
--
-- Safe to re-run: it skips creation if the email already exists.

do $$
declare
  new_user_id uuid := gen_random_uuid();
  existing_id uuid;
begin
  select id into existing_id from auth.users where email = 'owner.test@milkapp.local';

  if existing_id is not null then
    raise notice 'User already exists (id: %), skipping.', existing_id;
    return;
  end if;

  insert into auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    last_sign_in_at,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at,
    confirmation_token,
    email_change,
    email_change_token_new,
    recovery_token
  ) values (
    '00000000-0000-0000-0000-000000000000',
    new_user_id,
    'authenticated',
    'authenticated',
    'owner.test@milkapp.local',
    crypt('Test@1234', gen_salt('bf')),
    now(),
    now(),
    '{"provider":"email","providers":["email"]}',
    '{}',
    now(),
    now(),
    '',
    '',
    '',
    ''
  );

  insert into auth.identities (
    id,
    user_id,
    provider_id,
    identity_data,
    provider,
    last_sign_in_at,
    created_at,
    updated_at
  ) values (
    gen_random_uuid(),
    new_user_id,
    new_user_id::text,
    jsonb_build_object('sub', new_user_id::text, 'email', 'owner.test@milkapp.local'),
    'email',
    now(),
    now(),
    now()
  );

  -- Upsert: some projects have a trigger on auth.users that auto-creates a
  -- public.users row on signup, which would otherwise collide on the id PK here.
  insert into public.users (id, email, name, role, is_active)
  values (new_user_id, 'owner.test@milkapp.local', 'Test Owner', 'owner', true)
  on conflict (id) do update set
    email = excluded.email,
    name = excluded.name,
    role = excluded.role,
    is_active = excluded.is_active;

  raise notice 'Created dummy user (id: %)', new_user_id;
end $$;
