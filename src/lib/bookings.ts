import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  addPreviewBooking,
  advancePreviewBooking,
  getPreviewBookings,
  isPreviewMode,
  respondToPreviewEstimate,
  updatePreviewEstimate,
} from '@/lib/demo-mode';

export type BookingInput = {
  service: string;
  brand: string;
  model: string;
  problem: string;
  date: string;
  time: string;
  address: string;
  paymentMethod: 'Telebirr' | 'CBE' | 'Cash on Delivery';
  preferredTechnicianId?: string | null;
};

export type TechnicianOption = {
  id: string;
  full_name: string;
  technician_bio: string;
  technician_services: string[];
  service_area: string;
  years_experience: number;
  technician_avatar_url?: string;
};

export type TechnicianProfile = TechnicianOption & {
  phone: string;
  technician_available: boolean;
  technician_approved: boolean;
  technician_certifications: string[];
  technician_review_status: 'Pending' | 'Approved' | 'Rejected';
  technician_submitted_at: string | null;
  technician_approved_at: string | null;
  technician_review_note: string;
};

export type TechnicianReview = TechnicianOption & {
  technician_approved: boolean;
  technician_review_status: 'Pending' | 'Approved' | 'Rejected';
  technician_approved_at: string | null;
  technician_review_note: string;
  technician_certifications: string[];
};

export type AssignedTechnician = {
  full_name: string;
  phone: string;
  technician_bio: string;
  years_experience: number;
};

export type BookingRow = {
  id: string;
  service: string;
  brand: string;
  model: string | null;
  problem: string;
  appointment_date: string;
  appointment_time: string;
  address: string;
  payment_method: 'Telebirr' | 'CBE' | 'Cash on Delivery';
  status: string;
  diagnosis: string | null;
  estimated_amount: number | null;
  quotation_status: string;
  created_at: string;
  assigned_technician_id?: string | null;
  preferred_technician_id?: string | null;
};

function getConfiguredClient() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured yet. Add the project URL and publishable key to the .env file.');
  }
  return supabase;
}

export async function createBooking(input: BookingInput): Promise<BookingRow> {
  if (isPreviewMode()) return addPreviewBooking(input);
  const client = getConfiguredClient();
  const { data: { user }, error: userError } = await client.auth.getUser();

  if (userError || !user) {
    throw new Error('Please sign in before confirming a service request.');
  }

  const { data, error } = await client
    .from('bookings')
    .insert({
      client_id: user.id,
      service: input.service,
      brand: input.brand,
      model: input.model || null,
      problem: input.problem,
      appointment_date: input.date,
      appointment_time: input.time,
      address: input.address,
      payment_method: input.paymentMethod,
      preferred_technician_id: input.preferredTechnicianId ?? null,
    })
    .select('id, service, brand, model, problem, appointment_date, appointment_time, address, payment_method, status, diagnosis, estimated_amount, quotation_status, created_at, assigned_technician_id, preferred_technician_id')
    .single();

  if (error) throw new Error(error.message);
  return data as BookingRow;
}

export async function getMyBookings(): Promise<BookingRow[]> {
  if (isPreviewMode()) return getPreviewBookings();
  const client = getConfiguredClient();
  const { data: { user }, error: userError } = await client.auth.getUser();

  if (userError || !user) {
    throw new Error('Please sign in to view your service requests.');
  }

  const { data, error } = await client
    .from('bookings')
    .select('id, service, brand, model, problem, appointment_date, appointment_time, address, payment_method, status, diagnosis, estimated_amount, quotation_status, created_at, assigned_technician_id, preferred_technician_id')
    .eq('client_id', user.id)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as BookingRow[];
}

export async function getAssignedBookings(): Promise<BookingRow[]> {
  if (isPreviewMode()) return getPreviewBookings();
  const client = getConfiguredClient();
  const { data: { user }, error: userError } = await client.auth.getUser();

  if (userError || !user) {
    throw new Error('Please sign in to view assigned requests.');
  }

  const { data, error } = await client
    .from('bookings')
    .select('id, service, brand, model, problem, appointment_date, appointment_time, address, payment_method, status, diagnosis, estimated_amount, quotation_status, created_at, assigned_technician_id, preferred_technician_id')
    .eq('assigned_technician_id', user.id)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as BookingRow[];
}

export async function listAvailableTechnicians(service: string, date: string, time: string, address: string): Promise<TechnicianOption[]> {
  if (isPreviewMode()) return [];
  const { data, error } = await getConfiguredClient().rpc('list_available_technicians', {
    p_service: service, p_date: date, p_time: time, p_address: address,
  });
  if (error) throw new Error(error.message);
  return (data ?? []) as TechnicianOption[];
}

export async function getMyAssignedTechnician(bookingId: string): Promise<AssignedTechnician | null> {
  if (isPreviewMode()) return null;
  const { data, error } = await getConfiguredClient().rpc('get_my_assigned_technician', { p_booking_id: bookingId });
  if (error) throw new Error(error.message);
  return ((data ?? []) as AssignedTechnician[])[0] ?? null;
}

export async function getTechnicianProfile(): Promise<TechnicianProfile> {
  const client = getConfiguredClient();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) throw new Error('Sign in to edit your technician profile.');
  const { data, error } = await client.from('profiles')
    .select('id, full_name, phone, technician_bio, technician_services, service_area, years_experience, technician_available, technician_approved, technician_avatar_url, technician_certifications, technician_review_status, technician_submitted_at, technician_approved_at, technician_review_note')
    .eq('id', user.id).single();
  if (error) throw new Error(error.message);
  return data as TechnicianProfile;
}

export async function saveTechnicianProfile(input: { bio: string; services: string[]; area: string; years: number; available: boolean; avatarUrl?: string; certifications?: string[] }): Promise<void> {
  const { error } = await getConfiguredClient().rpc('save_technician_profile', {
    p_bio: input.bio, p_services: input.services, p_area: input.area, p_years: input.years, p_available: input.available,
    p_avatar_url: input.avatarUrl ?? '', p_certifications: input.certifications ?? [],
  });
  if (error) throw new Error(error.message);
}

export async function uploadTechnicianAvatar(file: Blob, filename: string, contentType: string): Promise<string> {
  const client = getConfiguredClient();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) throw new Error('Sign in before changing your profile photo.');
  const extension = filename.split('.').pop()?.toLowerCase() || 'jpg';
  const path = `${user.id}/profile.${extension}`;
  const { error: uploadError } = await client.storage.from('technician-avatars').upload(path, file, {
    upsert: true, contentType, cacheControl: '3600',
  });
  if (uploadError) throw new Error(uploadError.message);
  const publicUrl = `${client.storage.from('technician-avatars').getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
  const { error: profileError } = await client.from('profiles').update({ technician_avatar_url: publicUrl }).eq('id', user.id);
  if (profileError) throw new Error(profileError.message);
  return publicUrl;
}

export async function getDispatchBookings(): Promise<BookingRow[]> {
  const { data, error } = await getConfiguredClient().rpc('get_dispatch_bookings');
  if (error) throw new Error(error.message);
  return (data ?? []) as BookingRow[];
}

export async function getAdminBookings(): Promise<BookingRow[]> {
  const client = getConfiguredClient();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) throw new Error('Sign in with an admin account to view all service requests.');
  const { data: profile, error: profileError } = await client.from('profiles').select('role').eq('id', user.id).single();
  if (profileError) throw new Error(profileError.message);
  if (profile.role !== 'Admin') throw new Error('Admin access is required to view all service requests.');

  const { data, error } = await client
    .from('bookings')
    .select('id, service, brand, model, problem, appointment_date, appointment_time, address, payment_method, status, diagnosis, estimated_amount, quotation_status, created_at, assigned_technician_id, preferred_technician_id')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []) as BookingRow[];
}

export async function listTechnicianReviews(): Promise<TechnicianReview[]> {
  const { data, error } = await getConfiguredClient().rpc('list_technician_reviews');
  if (error) throw new Error(error.message);
  return (data ?? []) as TechnicianReview[];
}

export async function reviewTechnician(technicianId: string, approved: boolean, reviewNote = ''): Promise<void> {
  const { error } = await getConfiguredClient().rpc('admin_review_technician', { p_technician_id: technicianId, p_approved: approved, p_review_note: reviewNote });
  if (error) throw new Error(error.message);
}

export async function assignTechnician(bookingId: string, technicianId: string): Promise<void> {
  const { error } = await getConfiguredClient().rpc('admin_assign_technician', { p_booking_id: bookingId, p_technician_id: technicianId });
  if (error) throw new Error(error.message);
}

export async function submitTechnicianEstimate(
  id: string,
  diagnosis: string,
  estimatedAmount: number,
): Promise<void> {
  if (isPreviewMode()) {
    updatePreviewEstimate(id, diagnosis, estimatedAmount);
    return;
  }
  const client = getConfiguredClient();
  const { error } = await client.rpc('submit_technician_estimate', {
    p_booking_id: id,
    p_diagnosis: diagnosis,
    p_estimated_amount: estimatedAmount,
  });

  if (error) throw new Error(error.message);
}

export async function respondToTechnicianEstimate(id: string, approved: boolean): Promise<void> {
  if (isPreviewMode()) {
    respondToPreviewEstimate(id, approved);
    return;
  }
  const client = getConfiguredClient();
  const { error } = await client.rpc('respond_to_technician_estimate', {
    p_booking_id: id,
    p_approved: approved,
  });

  if (error) throw new Error(error.message);
}

export async function advanceTechnicianBooking(id: string, status: string): Promise<void> {
  if (isPreviewMode()) {
    advancePreviewBooking(id, status);
    return;
  }
  const client = getConfiguredClient();
  const { error } = await client.rpc('advance_technician_booking', {
    p_booking_id: id,
    p_new_status: status,
  });

  if (error) throw new Error(error.message);
}
