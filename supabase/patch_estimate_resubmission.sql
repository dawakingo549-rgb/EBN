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
    raise exception 'This request already has an estimate or cannot be quoted at this stage.';
  end if;
end;
$$;

revoke all on function public.submit_technician_estimate(uuid, text, numeric) from public, anon;
grant execute on function public.submit_technician_estimate(uuid, text, numeric) to authenticated;
