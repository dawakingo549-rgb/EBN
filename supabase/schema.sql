-- Run this once in Supabase Dashboard → SQL Editor for your project.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  role text not null default 'Client' check (role in ('Client', 'Technician')),
  phone text not null default '',
  addresses jsonb not null default '[]'::jsonb,
  payment_method text not null default 'Cash on Delivery' check (payment_method in ('Telebirr', 'CBE', 'Cash on Delivery')),
  language text not null default 'en' check (language in ('en', 'am', 'om')),
  notifications_enabled boolean not null default true,
  email_updates_enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    case when new.raw_user_meta_data ->> 'role' = 'Technician' then 'Technician' else 'Client' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute procedure public.create_profile_for_new_user();

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references auth.users (id) on delete cascade,
  assigned_technician_id uuid references public.profiles (id) on delete set null,
  service text not null,
  brand text not null,
  model text,
  problem text not null,
  appointment_date text not null,
  appointment_time text not null,
  address text not null,
  payment_method text not null default 'Cash on Delivery' check (payment_method in ('Telebirr', 'CBE', 'Cash on Delivery')),
  status text not null default 'Request Received'
    check (status in ('Request Received', 'Technician Assigned', 'Diagnosis', 'Awaiting Customer Approval', 'Estimate Declined', 'In Progress', 'Repair Completed', 'Completed', 'Cancelled')),
  diagnosis text,
  estimated_amount numeric(10, 2),
  quotation_status text not null default 'not_sent'
    check (quotation_status in ('not_sent', 'awaiting_approval', 'approved', 'declined')),
  created_at timestamptz not null default now()
);

-- These ALTERs also update projects that already ran an earlier version of this file.
alter table public.profiles add column if not exists phone text not null default '';
alter table public.profiles add column if not exists addresses jsonb not null default '[]'::jsonb;
alter table public.profiles add column if not exists payment_method text not null default 'Cash on Delivery';
alter table public.profiles add column if not exists language text not null default 'en';
alter table public.profiles add column if not exists notifications_enabled boolean not null default true;
alter table public.profiles add column if not exists email_updates_enabled boolean not null default true;
alter table public.bookings add column if not exists payment_method text not null default 'Cash on Delivery';
alter table public.bookings add column if not exists diagnosis text;
alter table public.bookings add column if not exists estimated_amount numeric(10, 2);
alter table public.bookings add column if not exists quotation_status text not null default 'not_sent';
alter table public.bookings drop constraint if exists bookings_status_check;
alter table public.bookings add constraint bookings_status_check
  check (status in ('Request Received', 'Technician Assigned', 'Diagnosis', 'Awaiting Customer Approval', 'Estimate Declined', 'In Progress', 'Repair Completed', 'Completed', 'Cancelled'));
alter table public.bookings drop constraint if exists bookings_quotation_status_check;
alter table public.bookings add constraint bookings_quotation_status_check
  check (quotation_status in ('not_sent', 'awaiting_approval', 'approved', 'declined'));
alter table public.bookings drop constraint if exists bookings_estimated_amount_check;
alter table public.bookings add constraint bookings_estimated_amount_check
  check (estimated_amount is null or estimated_amount >= 0);

alter table public.profiles enable row level security;
alter table public.bookings enable row level security;

drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

drop policy if exists "Users can update their own profile settings" on public.profiles;
create policy "Users can update their own profile settings"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "Clients can read their bookings and assigned technicians can read them" on public.bookings;
create policy "Clients can read their bookings and assigned technicians can read them"
  on public.bookings for select to authenticated
  using (
    client_id = (select auth.uid())
    or assigned_technician_id = (select auth.uid())
  );

drop policy if exists "Clients can create their own bookings" on public.bookings;
create policy "Clients can create their own bookings"
  on public.bookings for insert to authenticated
  with check (
    client_id = (select auth.uid())
    and assigned_technician_id is null
    and status = 'Request Received'
  );

drop policy if exists "Assigned technicians can update booking status" on public.bookings;

-- Expose only the operations required by the app's signed-in screens.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, phone, addresses, payment_method, language, notifications_enabled, email_updates_enabled)
  on public.profiles to authenticated;
revoke all on public.bookings from anon, authenticated;
grant select, insert on public.bookings to authenticated;
grant select (payment_method) on public.bookings to authenticated;

create or replace function public.submit_technician_estimate(
  p_booking_id uuid,
  p_diagnosis text,
  p_estimated_amount numeric
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'Technician'
  ) then
    raise exception 'Only an authenticated technician can submit an estimate.';
  end if;
  if length(trim(coalesce(p_diagnosis, ''))) = 0 then
    raise exception 'Enter the diagnosis before sending an estimate.';
  end if;
  if p_estimated_amount is null or p_estimated_amount < 0 then
    raise exception 'Enter a valid estimated amount.';
  end if;

  update public.bookings
  set diagnosis = trim(p_diagnosis),
      estimated_amount = p_estimated_amount,
      quotation_status = 'awaiting_approval',
      status = 'Awaiting Customer Approval'
  where id = p_booking_id
    and assigned_technician_id = auth.uid()
    and (
      (status = 'Technician Assigned' and quotation_status = 'not_sent')
      or (status = 'Estimate Declined' and quotation_status = 'declined')
    );

  if not found then
    raise exception 'This request is not assigned to you or cannot be quoted at this stage.';
  end if;
end;
$$;

create or replace function public.respond_to_technician_estimate(
  p_booking_id uuid,
  p_approved boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in before responding to the estimate.';
  end if;

  update public.bookings
  set quotation_status = case when p_approved then 'approved' else 'declined' end,
      status = case when p_approved then 'Diagnosis' else 'Estimate Declined' end
  where id = p_booking_id
    and client_id = auth.uid()
    and quotation_status = 'awaiting_approval';

  if not found then
    raise exception 'This estimate is no longer waiting for your response.';
  end if;
end;
$$;

create or replace function public.advance_technician_booking(
  p_booking_id uuid,
  p_new_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'Technician'
  ) then
    raise exception 'Only an authenticated technician can update repair progress.';
  end if;

  update public.bookings
  set status = p_new_status
  where id = p_booking_id
    and assigned_technician_id = auth.uid()
    and (
      (status = 'Diagnosis' and quotation_status = 'approved' and p_new_status = 'In Progress')
      or (status = 'In Progress' and p_new_status = 'Repair Completed')
    );

  if not found then
    raise exception 'This request cannot move to that stage yet.';
  end if;
end;
$$;

revoke all on function public.submit_technician_estimate(uuid, text, numeric) from public, anon;
revoke all on function public.respond_to_technician_estimate(uuid, boolean) from public, anon;
revoke all on function public.advance_technician_booking(uuid, text) from public, anon;
grant execute on function public.submit_technician_estimate(uuid, text, numeric) to authenticated;
grant execute on function public.respond_to_technician_estimate(uuid, boolean) to authenticated;
grant execute on function public.advance_technician_booking(uuid, text) to authenticated;

create index if not exists bookings_client_created_idx
  on public.bookings (client_id, created_at desc);
create index if not exists bookings_technician_idx
  on public.bookings (assigned_technician_id);
-- Install notification history and technician-to-customer messages.
-- Safe to run after supabase/schema.sql. Run in Supabase Dashboard -> SQL Editor.

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users (id) on delete cascade,
  booking_id uuid references public.bookings (id) on delete cascade,
  kind text not null check (kind in ('request', 'estimate', 'approval', 'status', 'message')),
  title text not null,
  body text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.booking_messages (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  recipient_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);

alter table public.notifications enable row level security;
alter table public.booking_messages enable row level security;

drop policy if exists "Recipients can read their notifications" on public.notifications;
create policy "Recipients can read their notifications"
  on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));

drop policy if exists "Recipients can mark their notifications read" on public.notifications;
create policy "Recipients can mark their notifications read"
  on public.notifications for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

drop policy if exists "Booking participants can read messages" on public.booking_messages;
create policy "Booking participants can read messages"
  on public.booking_messages for select to authenticated
  using (sender_id = (select auth.uid()) or recipient_id = (select auth.uid()));

revoke all on public.notifications from public, anon, authenticated;
grant select, update (is_read) on public.notifications to authenticated;
revoke all on public.booking_messages from public, anon, authenticated;
grant select on public.booking_messages to authenticated;

create or replace function public.notify_booking_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.notifications (recipient_id, booking_id, kind, title, body)
    values (
      new.client_id,
      new.id,
      'request',
      'Request received',
      new.service || ' request received. We will notify you when the technician sends an update.'
    );
    return new;
  end if;

  if new.quotation_status is distinct from old.quotation_status then
    if new.quotation_status = 'awaiting_approval' then
      insert into public.notifications (recipient_id, booking_id, kind, title, body)
      values (
        new.client_id,
        new.id,
        'estimate',
        'Technician estimate ready',
        'Your technician sent a diagnosis and estimate for ' || new.service || '. Open My Requests to review it.'
      );
    elsif new.quotation_status in ('approved', 'declined') then
      if new.assigned_technician_id is not null then
        insert into public.notifications (recipient_id, booking_id, kind, title, body)
        values (
          new.assigned_technician_id,
          new.id,
          'approval',
          case when new.quotation_status = 'approved' then 'Customer approved the estimate' else 'Customer declined the estimate' end,
          case when new.quotation_status = 'approved' then 'The customer approved your estimate for ' || new.service || '. You may start the repair.'
            else 'The customer declined your estimate for ' || new.service || '. You may send a revised estimate.' end
        );
      end if;

      insert into public.notifications (recipient_id, booking_id, kind, title, body)
      values (
        new.client_id,
        new.id,
        'approval',
        case when new.quotation_status = 'approved' then 'Estimate approved' else 'Estimate declined' end,
        case when new.quotation_status = 'approved' then 'You approved the estimate for ' || new.service || '. The technician can begin the repair.'
          else 'You declined the estimate for ' || new.service || '. The technician can send a revised estimate.' end
      );
    end if;
  elsif new.status is distinct from old.status then
    if new.status = 'Technician Assigned' then
      insert into public.notifications (recipient_id, booking_id, kind, title, body)
      values (new.client_id, new.id, 'status', 'Technician assigned', 'A technician has been assigned to your ' || new.service || ' request.');
    elsif new.status = 'In Progress' then
      insert into public.notifications (recipient_id, booking_id, kind, title, body)
      values (new.client_id, new.id, 'status', 'Repair started', 'The technician has started repairing your ' || new.service || '.');
    elsif new.status in ('Repair Completed', 'Completed') then
      insert into public.notifications (recipient_id, booking_id, kind, title, body)
      values (new.client_id, new.id, 'status', 'Repair completed', 'The technician marked your ' || new.service || ' repair as complete.');
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists on_booking_change_notify on public.bookings;
create trigger on_booking_change_notify
  after insert or update of status, quotation_status on public.bookings
  for each row execute procedure public.notify_booking_change();

create or replace function public.notify_booking_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sender_role text;
  v_service text;
begin
  select role into v_sender_role
  from public.profiles
  where id = new.sender_id;

  select service into v_service
  from public.bookings
  where id = new.booking_id;

  insert into public.notifications (recipient_id, booking_id, kind, title, body)
  values (
    new.recipient_id,
    new.booking_id,
    'message',
    case when v_sender_role = 'Technician' then 'Message from your technician' else 'Message from your customer' end
      || case when v_service is null then '' else ' · ' || v_service end,
    new.body
  );
  return new;
end;
$$;

drop trigger if exists on_booking_message_notify on public.booking_messages;
create trigger on_booking_message_notify
  after insert on public.booking_messages
  for each row execute procedure public.notify_booking_message();

create or replace function public.send_technician_message(
  p_booking_id uuid,
  p_message text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client_id uuid;
  v_message text := trim(coalesce(p_message, ''));
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'Technician'
  ) then
    raise exception 'Only an authenticated technician can message a customer.';
  end if;

  if length(v_message) = 0 or length(v_message) > 1000 then
    raise exception 'Enter a message between 1 and 1000 characters.';
  end if;

  select client_id into v_client_id
  from public.bookings
  where id = p_booking_id and assigned_technician_id = auth.uid();

  if not found then
    raise exception 'This request is not assigned to your technician account.';
  end if;

  insert into public.booking_messages (booking_id, sender_id, recipient_id, body)
  values (p_booking_id, auth.uid(), v_client_id, v_message);
end;
$$;

revoke all on function public.notify_booking_change() from public, anon, authenticated;
revoke all on function public.notify_booking_message() from public, anon, authenticated;
revoke all on function public.send_technician_message(uuid, text) from public, anon;
grant execute on function public.send_technician_message(uuid, text) to authenticated;

create index if not exists notifications_recipient_created_idx
  on public.notifications (recipient_id, created_at desc);
create index if not exists booking_messages_booking_created_idx
  on public.booking_messages (booking_id, created_at desc);

