-- Run once in Supabase Dashboard → SQL Editor to enable account-synced app settings.
alter table public.profiles add column if not exists phone text not null default '';
alter table public.profiles add column if not exists addresses jsonb not null default '[]'::jsonb;
alter table public.profiles add column if not exists payment_method text not null default 'Cash on Delivery';
alter table public.profiles add column if not exists language text not null default 'en';
alter table public.profiles add column if not exists notifications_enabled boolean not null default true;
alter table public.profiles add column if not exists email_updates_enabled boolean not null default true;

alter table public.profiles drop constraint if exists profiles_payment_method_check;
alter table public.profiles add constraint profiles_payment_method_check
  check (payment_method in ('Telebirr', 'CBE', 'Cash on Delivery'));
alter table public.profiles drop constraint if exists profiles_language_check;
alter table public.profiles add constraint profiles_language_check check (language in ('en', 'am', 'om'));
alter table public.profiles drop constraint if exists profiles_addresses_array_check;
alter table public.profiles add constraint profiles_addresses_array_check check (jsonb_typeof(addresses) = 'array');

alter table public.bookings add column if not exists payment_method text not null default 'Cash on Delivery';
alter table public.bookings drop constraint if exists bookings_payment_method_check;
alter table public.bookings add constraint bookings_payment_method_check
  check (payment_method in ('Telebirr', 'CBE', 'Cash on Delivery'));

alter table public.profiles enable row level security;
drop policy if exists "Users can update their own profile settings" on public.profiles;
create policy "Users can update their own profile settings"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

grant update (full_name, phone, addresses, payment_method, language, notifications_enabled, email_updates_enabled)
  on public.profiles to authenticated;
grant select (payment_method) on public.bookings to authenticated;
