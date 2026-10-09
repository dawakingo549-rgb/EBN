-- Technician directory, customer preferences, and protected admin dispatch.
-- Run once in Supabase Dashboard -> SQL Editor after schema.sql.

alter table public.profiles add column if not exists technician_bio text not null default '';
alter table public.profiles add column if not exists technician_services text[] not null default '{}';
alter table public.profiles add column if not exists service_area text not null default '';
alter table public.profiles add column if not exists years_experience integer not null default 0;
alter table public.profiles add column if not exists technician_approved boolean not null default false;
alter table public.profiles add column if not exists technician_available boolean not null default false;
alter table public.profiles add column if not exists technician_avatar_url text not null default '';
alter table public.profiles add column if not exists technician_certifications text[] not null default '{}';
alter table public.profiles add column if not exists technician_review_status text not null default 'Pending';
alter table public.profiles add column if not exists technician_submitted_at timestamptz;
alter table public.profiles add column if not exists technician_approved_at timestamptz;
alter table public.profiles add column if not exists technician_approved_by uuid references public.profiles(id) on delete set null;
alter table public.profiles add column if not exists technician_review_note text not null default '';
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('Client', 'Technician', 'Admin'));
alter table public.profiles drop constraint if exists profiles_years_experience_check;
alter table public.profiles add constraint profiles_years_experience_check check (years_experience between 0 and 60);
alter table public.profiles drop constraint if exists profiles_technician_services_check;
alter table public.profiles add constraint profiles_technician_services_check check (cardinality(technician_services) <= 20);
alter table public.profiles drop constraint if exists profiles_technician_review_status_check;
alter table public.profiles add constraint profiles_technician_review_status_check check (technician_review_status in ('Pending', 'Approved', 'Rejected'));
update public.profiles set technician_review_status = 'Approved', technician_approved_at = coalesce(technician_approved_at, created_at)
where role = 'Technician' and technician_approved and technician_review_status <> 'Approved';

alter table public.bookings add column if not exists preferred_technician_id uuid references public.profiles(id) on delete set null;

-- Technicians can edit only the professional details shown in the customer directory.
grant update (technician_bio, technician_services, service_area, years_experience, technician_available, technician_avatar_url, technician_certifications)
  on public.profiles to authenticated;

-- Public profile photos only. The technician can upload/change files in their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('technician-avatars', 'technician-avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];
drop policy if exists "Technicians upload own avatar" on storage.objects;
create policy "Technicians upload own avatar" on storage.objects for insert to authenticated
with check (bucket_id = 'technician-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'Technician'));
drop policy if exists "Technicians update own avatar" on storage.objects;
create policy "Technicians update own avatar" on storage.objects for update to authenticated
using (bucket_id = 'technician-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'Technician'))
with check (bucket_id = 'technician-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'Technician'));
drop policy if exists "Technicians delete own avatar" on storage.objects;
create policy "Technicians delete own avatar" on storage.objects for delete to authenticated
using (bucket_id = 'technician-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'Technician'));

drop policy if exists "Admins can read dispatch bookings" on public.bookings;
create policy "Admins can read dispatch bookings" on public.bookings
  for select to authenticated using (
    exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'Admin')
  );

drop function if exists public.list_available_technicians(text, text, text, text);
create or replace function public.list_available_technicians(
  p_service text,
  p_date text,
  p_time text,
  p_address text
)
returns table (
  id uuid,
  full_name text,
  technician_bio text,
  technician_services text[],
  service_area text,
  years_experience integer,
  technician_avatar_url text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Sign in to view available technicians.'; end if;
  return query
    select p.id, p.full_name, p.technician_bio, p.technician_services, p.service_area, p.years_experience, p.technician_avatar_url
    from public.profiles p
    where p.role = 'Technician'
      and p.technician_approved
      and p.technician_available
      and p_service = any(p.technician_services)
      and (p.service_area = '' or position(lower(p.service_area) in lower(coalesce(p_address, ''))) > 0)
      and not exists (
        select 1 from public.bookings b
        where b.assigned_technician_id = p.id
          and b.appointment_date = p_date
          and b.appointment_time = p_time
          and b.status not in ('Completed', 'Cancelled')
      )
    order by p.id;
end;
$$;

drop function if exists public.save_technician_profile(text, text[], text, integer, boolean);
create or replace function public.save_technician_profile(
  p_bio text,
  p_services text[],
  p_area text,
  p_years integer,
  p_available boolean,
  p_avatar_url text,
  p_certifications text[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles where id = auth.uid() and role = 'Technician'
  ) then raise exception 'Only a technician can update their professional profile.'; end if;
  if length(trim(coalesce(p_bio, ''))) > 500 or p_years not between 0 and 60 or cardinality(coalesce(p_services, '{}')) > 20
    or cardinality(coalesce(p_certifications, '{}')) > 20 or length(coalesce(p_avatar_url, '')) > 1000 then
    raise exception 'Check the profile details and try again.';
  end if;
  update public.profiles set
    technician_bio = trim(coalesce(p_bio, '')),
    technician_services = coalesce(p_services, '{}'),
    service_area = trim(coalesce(p_area, '')),
    years_experience = p_years,
    technician_available = p_available and technician_approved,
    technician_avatar_url = coalesce(p_avatar_url, ''),
    technician_certifications = coalesce(p_certifications, '{}'),
    technician_submitted_at = case when technician_approved then technician_submitted_at else now() end,
    technician_review_status = case when technician_approved then 'Approved' else 'Pending' end,
    technician_review_note = case when technician_approved then technician_review_note else '' end
  where id = auth.uid() and role = 'Technician';
end;
$$;

drop function if exists public.list_technician_reviews();
create or replace function public.list_technician_reviews()
returns table (
  id uuid, full_name text, technician_bio text, technician_services text[], service_area text,
  years_experience integer, technician_approved boolean, technician_review_status text,
  technician_approved_at timestamptz, technician_review_note text, technician_avatar_url text,
  technician_certifications text[]
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid() and role = 'Admin') then
    raise exception 'Admin access is required.';
  end if;
  return query select p.id, p.full_name, p.technician_bio, p.technician_services, p.service_area, p.years_experience,
    p.technician_approved, p.technician_review_status, p.technician_approved_at, p.technician_review_note,
    p.technician_avatar_url, p.technician_certifications
    from public.profiles p where p.role = 'Technician' order by p.technician_approved, p.full_name;
end;
$$;

create or replace function public.get_dispatch_bookings()
returns setof public.bookings
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid() and role = 'Admin') then
    raise exception 'Admin access is required.';
  end if;
  return query select b.* from public.bookings b
    where b.assigned_technician_id is null and b.status = 'Request Received'
    order by b.created_at asc;
end;
$$;

drop function if exists public.admin_review_technician(uuid, boolean);
create or replace function public.admin_review_technician(p_technician_id uuid, p_approved boolean, p_review_note text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_previous_status text; v_next_status text;
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid() and role = 'Admin') then
    raise exception 'Admin access is required.';
  end if;
  select technician_review_status into v_previous_status from public.profiles
  where id = p_technician_id and role = 'Technician' for update;
  if not found then raise exception 'Technician account not found.'; end if;
  v_next_status := case when p_approved then 'Approved' else 'Rejected' end;
  update public.profiles set technician_approved = p_approved,
    technician_review_status = v_next_status,
    technician_approved_at = case when p_approved then coalesce(technician_approved_at, now()) else technician_approved_at end,
    technician_approved_by = case when p_approved then auth.uid() else technician_approved_by end,
    technician_review_note = trim(coalesce(p_review_note, '')),
    technician_available = case when p_approved then technician_available else false end
  where id = p_technician_id and role = 'Technician';
  if v_previous_status is distinct from v_next_status then
    insert into public.notifications (recipient_id, booking_id, kind, title, body)
    values (p_technician_id, null, 'status',
      case when p_approved then 'EBN approved your technician profile' else 'EBN needs updates to your technician profile' end,
      case when p_approved then 'Your technician profile is approved. You can now set your availability for assignments.'
        else coalesce(nullif(trim(p_review_note), ''), 'Please review your profile and contact EBN for the changes needed.') end);
  end if;
end;
$$;

create or replace function public.admin_assign_technician(p_booking_id uuid, p_technician_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_booking public.bookings%rowtype;
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid() and role = 'Admin') then
    raise exception 'Admin access is required.';
  end if;
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found or v_booking.assigned_technician_id is not null or v_booking.status <> 'Request Received' then
    raise exception 'This request has already been assigned or is no longer waiting for assignment.';
  end if;
  if not exists (
    select 1 from public.profiles p where p.id = p_technician_id and p.role = 'Technician'
      and p.technician_approved and p.technician_available
      and v_booking.service = any(p.technician_services)
      and (p.service_area = '' or position(lower(p.service_area) in lower(v_booking.address)) > 0)
      and not exists (select 1 from public.bookings b where b.assigned_technician_id = p.id
        and b.appointment_date = v_booking.appointment_date and b.appointment_time = v_booking.appointment_time
        and b.status not in ('Completed', 'Cancelled'))
  ) then raise exception 'Choose an approved, available technician qualified for this service, area, and appointment slot.'; end if;

  update public.bookings set assigned_technician_id = p_technician_id, status = 'Technician Assigned'
  where id = p_booking_id;
end;
$$;

create or replace function public.get_my_assigned_technician(p_booking_id uuid)
returns table (full_name text, phone text, technician_bio text, years_experience integer)
language sql
stable
security definer
set search_path = ''
as $$
  select p.full_name, p.phone, p.technician_bio, p.years_experience
  from public.bookings b join public.profiles p on p.id = b.assigned_technician_id
  where b.id = p_booking_id and b.client_id = auth.uid();
$$;

revoke all on function public.list_available_technicians(text, text, text, text) from public, anon;
revoke all on function public.save_technician_profile(text, text[], text, integer, boolean, text, text[]) from public, anon;
revoke all on function public.get_dispatch_bookings() from public, anon;
revoke all on function public.list_technician_reviews() from public, anon;
revoke all on function public.admin_review_technician(uuid, boolean, text) from public, anon;
revoke all on function public.admin_assign_technician(uuid, uuid) from public, anon;
revoke all on function public.get_my_assigned_technician(uuid) from public, anon;
grant execute on function public.list_available_technicians(text, text, text, text) to authenticated;
grant execute on function public.save_technician_profile(text, text[], text, integer, boolean, text, text[]) to authenticated;
grant execute on function public.get_dispatch_bookings() to authenticated;
grant execute on function public.list_technician_reviews() to authenticated;
grant execute on function public.admin_review_technician(uuid, boolean, text) to authenticated;
grant execute on function public.admin_assign_technician(uuid, uuid) to authenticated;
grant execute on function public.get_my_assigned_technician(uuid) to authenticated;

create or replace function public.notify_booking_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_technician_name text;
begin
  if tg_op = 'INSERT' then
    insert into public.notifications (recipient_id, booking_id, kind, title, body)
    values (new.client_id, new.id, 'request', 'Request received', new.service || ' request received. We will notify you when a technician is assigned.');
    return new;
  end if;
  if new.assigned_technician_id is distinct from old.assigned_technician_id and new.assigned_technician_id is not null then
    select full_name into v_technician_name from public.profiles where id = new.assigned_technician_id;
    insert into public.notifications (recipient_id, booking_id, kind, title, body)
    values (new.client_id, new.id, 'status', 'Technician assigned', coalesce(v_technician_name, 'A technician') || ' has been assigned to your ' || new.service || ' request.');
    insert into public.notifications (recipient_id, booking_id, kind, title, body)
    values (new.assigned_technician_id, new.id, 'status', 'New service request', 'You have been assigned a ' || new.service || ' request.');
    return new;
  end if;
  if new.quotation_status is distinct from old.quotation_status then
    if new.quotation_status = 'awaiting_approval' then
      insert into public.notifications (recipient_id, booking_id, kind, title, body)
      values (new.client_id, new.id, 'estimate', 'Technician estimate ready', 'Your technician sent a diagnosis and estimate for ' || new.service || '. Open My Requests to review it.');
    elsif new.quotation_status in ('approved', 'declined') then
      if new.assigned_technician_id is not null then
        insert into public.notifications (recipient_id, booking_id, kind, title, body)
        values (new.assigned_technician_id, new.id, 'approval', case when new.quotation_status = 'approved' then 'Customer approved the estimate' else 'Customer declined the estimate' end,
          case when new.quotation_status = 'approved' then 'The customer approved your estimate for ' || new.service || '. You may start the repair.' else 'The customer declined your estimate for ' || new.service || '. You may send a revised estimate.' end);
      end if;
      insert into public.notifications (recipient_id, booking_id, kind, title, body)
      values (new.client_id, new.id, 'approval', case when new.quotation_status = 'approved' then 'Estimate approved' else 'Estimate declined' end,
        case when new.quotation_status = 'approved' then 'You approved the estimate for ' || new.service || '. The technician can begin the repair.' else 'You declined the estimate for ' || new.service || '. The technician can send a revised estimate.' end);
    end if;
  elsif new.status is distinct from old.status then
    if new.status = 'In Progress' then
      insert into public.notifications (recipient_id, booking_id, kind, title, body) values (new.client_id, new.id, 'status', 'Repair started', 'The technician has started repairing your ' || new.service || '.');
    elsif new.status in ('Repair Completed', 'Completed') then
      insert into public.notifications (recipient_id, booking_id, kind, title, body) values (new.client_id, new.id, 'status', 'Repair completed', 'The technician marked your ' || new.service || ' repair as complete.');
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists on_booking_change_notify on public.bookings;
create trigger on_booking_change_notify after insert or update of status, quotation_status, assigned_technician_id
  on public.bookings for each row execute procedure public.notify_booking_change();

-- IMPORTANT: Only after an actual trusted administrator exists, promote that known account manually:
-- update public.profiles set role = 'Admin' where id = '<verified-auth-user-uuid>';
-- Never put an Admin option in public sign-up or promote an account based on user metadata.
