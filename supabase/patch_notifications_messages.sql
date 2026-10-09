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
