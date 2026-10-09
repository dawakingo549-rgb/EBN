import type { BookingRow, TechnicianOption, TechnicianReview } from '@/lib/bookings';

export type PreviewNotification = {
  id: string;
  booking_id: string;
  kind: 'request' | 'estimate' | 'approval' | 'status' | 'message';
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
};

let previewEnabled = false;
const previewNotifications: PreviewNotification[] = [];

type PreviewAdminTechnician = TechnicianReview & { technician_available: boolean };

const previewAdminTechnicians: PreviewAdminTechnician[] = [
  {
    id: 'preview-admin-tech-daniel', full_name: 'Daniel Merga', technician_bio: 'Experienced in diagnosing and repairing home electronics, with a focus on clear customer updates.',
    technician_services: ['TV Repair', 'Sound System Repair'], service_area: 'Addis Ababa', years_experience: 6,
    technician_avatar_url: '', technician_approved: true, technician_review_status: 'Approved', technician_approved_at: '2024-05-15T00:00:00.000Z',
    technician_review_note: '', technician_certifications: ['Electronics Repair Certificate'], technician_available: true,
  },
  {
    id: 'preview-admin-tech-sara', full_name: 'Sara Bekele', technician_bio: 'Specializes in appliance diagnostics and safe repair practices.',
    technician_services: ['Refrigerator Repair', 'Washing Machine Repair'], service_area: 'Addis Ababa', years_experience: 4,
    technician_avatar_url: '', technician_approved: false, technician_review_status: 'Pending', technician_approved_at: null,
    technician_review_note: '', technician_certifications: ['Appliance Service Training'], technician_available: false,
  },
];

const previewAdminBookings: BookingRow[] = [
  {
    id: 'preview-admin-booking-tv', service: 'TV Repair', brand: 'Samsung', model: 'UN55RU7100',
    problem: 'The screen turns on, then goes black.', appointment_date: '2026-10-09', appointment_time: '10:00 AM – 12:00 PM',
    address: 'Bole, Addis Ababa', payment_method: 'Cash on Delivery', status: 'Request Received', diagnosis: null,
    estimated_amount: null, quotation_status: 'not_sent', created_at: '2026-10-05T12:00:00.000Z',
    assigned_technician_id: null, preferred_technician_id: 'preview-admin-tech-daniel',
  },
];

export function getPreviewAdminTechnicians(): TechnicianReview[] {
  return previewAdminTechnicians.map(({ technician_available: _available, ...technician }) => ({ ...technician }));
}

export function getPreviewDispatchBookings(): BookingRow[] {
  return previewAdminBookings.filter((booking) => !booking.assigned_technician_id && booking.status === 'Request Received').map((booking) => ({ ...booking }));
}

export function getPreviewAllAdminBookings(): BookingRow[] {
  return previewAdminBookings.map((booking) => ({ ...booking }));
}

export function getPreviewDispatchMatches(service: string, address: string): TechnicianOption[] {
  return previewAdminTechnicians
    .filter((technician) => technician.technician_approved && technician.technician_available && technician.technician_services.includes(service)
      && (!technician.service_area || address.toLowerCase().includes(technician.service_area.toLowerCase())))
    .map(({ technician_available: _available, ...technician }) => ({ ...technician }));
}

export function reviewPreviewTechnician(id: string, approved: boolean, note: string) {
  const technician = previewAdminTechnicians.find((item) => item.id === id);
  if (!technician) throw new Error('Preview technician was not found.');
  technician.technician_approved = approved;
  technician.technician_available = approved && technician.technician_available;
  technician.technician_review_status = approved ? 'Approved' : 'Rejected';
  technician.technician_review_note = note;
  if (approved) technician.technician_approved_at ??= new Date().toISOString();
}

export function assignPreviewTechnician(bookingId: string, technicianId: string) {
  const booking = previewAdminBookings.find((item) => item.id === bookingId);
  const technician = previewAdminTechnicians.find((item) => item.id === technicianId);
  if (!booking || !technician || !technician.technician_approved || !technician.technician_available || !technician.technician_services.includes(booking.service)) {
    throw new Error('Choose an eligible technician from the preview list.');
  }
  if (booking.assigned_technician_id || booking.status !== 'Request Received') throw new Error('This preview request has already been assigned.');
  booking.assigned_technician_id = technicianId;
  booking.status = 'Technician Assigned';
}

function addPreviewNotification(bookingId: string, kind: PreviewNotification['kind'], title: string, body: string) {
  previewNotifications.unshift({
    id: `preview-notification-${Date.now()}-${previewNotifications.length}`,
    booking_id: bookingId,
    kind,
    title,
    body,
    is_read: false,
    created_at: new Date().toISOString(),
  });
}

const previewBookings: BookingRow[] = [
  {
    id: 'preview-tv-request',
    service: 'TV Repair',
    brand: 'Samsung',
    model: 'UN55RU7100',
    problem: 'The screen turns on, then goes black.',
    appointment_date: '2026-10-09',
    appointment_time: '10:00 AM – 12:00 PM',
    address: 'Bole, Addis Ababa',
    payment_method: 'Cash on Delivery',
    status: 'Technician Assigned',
    diagnosis: null,
    estimated_amount: null,
    quotation_status: 'not_sent',
    created_at: '2026-10-05T12:00:00.000Z',
  },
];

export function startPreviewMode() {
  previewEnabled = true;
}

export function stopPreviewMode() {
  previewEnabled = false;
}

export function isPreviewMode() {
  return previewEnabled;
}

export function getPreviewBookings() {
  return previewBookings.map((booking) => ({ ...booking }));
}

export function getPreviewNotifications() {
  return previewNotifications.map((notification) => ({ ...notification }));
}

export function markPreviewNotificationRead(id: string) {
  const notification = previewNotifications.find((item) => item.id === id);
  if (notification) notification.is_read = true;
}

export function addPreviewBooking(input: {
  service: string;
  brand: string;
  model: string;
  problem: string;
  date: string;
  time: string;
  address: string;
  paymentMethod: 'Telebirr' | 'CBE' | 'Cash on Delivery';
}) {
  const booking: BookingRow = {
    id: `preview-${Date.now()}`,
    service: input.service,
    brand: input.brand,
    model: input.model || null,
    problem: input.problem,
    appointment_date: input.date,
    appointment_time: input.time,
    address: input.address,
    payment_method: input.paymentMethod,
    status: 'Technician Assigned',
    diagnosis: null,
    estimated_amount: null,
    quotation_status: 'not_sent',
    created_at: new Date().toISOString(),
  };
  previewBookings.unshift(booking);
  addPreviewNotification(booking.id, 'request', 'Request received', `${booking.service} request received for ${booking.appointment_date}.`);
  return { ...booking };
}

export function updatePreviewEstimate(id: string, diagnosis: string, amount: number) {
  const booking = previewBookings.find((item) => item.id === id);
  if (!booking) throw new Error('Preview request was not found.');
  const canSubmit = (booking.status === 'Technician Assigned' && booking.quotation_status === 'not_sent')
    || (booking.status === 'Estimate Declined' && booking.quotation_status === 'declined');
  if (!canSubmit) throw new Error('This request already has an estimate or has moved to another stage.');
  booking.diagnosis = diagnosis;
  booking.estimated_amount = amount;
  booking.quotation_status = 'awaiting_approval';
  booking.status = 'Awaiting Customer Approval';
  addPreviewNotification(booking.id, 'estimate', 'Technician estimate ready', `${booking.service}: ETB ${amount.toFixed(2)}. Open My Requests to review and approve or decline it.`);
}

export function respondToPreviewEstimate(id: string, approved: boolean) {
  const booking = previewBookings.find((item) => item.id === id);
  if (!booking) throw new Error('Preview request was not found.');
  if (booking.quotation_status !== 'awaiting_approval') {
    throw new Error('This estimate is no longer waiting for customer approval.');
  }
  booking.quotation_status = approved ? 'approved' : 'declined';
  booking.status = approved ? 'Diagnosis' : 'Estimate Declined';
  addPreviewNotification(booking.id, 'approval', approved ? 'Estimate approved' : 'Estimate declined', approved
    ? `You approved the estimate for ${booking.service}. The technician can begin the repair.`
    : `You declined the estimate for ${booking.service}. The technician can send a revised estimate.`);
}

export function advancePreviewBooking(id: string, status: string) {
  const booking = previewBookings.find((item) => item.id === id);
  if (!booking) throw new Error('Preview request was not found.');
  const isAllowedTransition = (booking.status === 'Diagnosis' && booking.quotation_status === 'approved' && status === 'In Progress')
    || (booking.status === 'In Progress' && status === 'Repair Completed');
  if (!isAllowedTransition) throw new Error('This request cannot move to that stage yet.');
  booking.status = status;
  addPreviewNotification(booking.id, 'status', status === 'In Progress' ? 'Repair started' : 'Repair completed', `${booking.service} status updated to ${status}.`);
}

export function addPreviewTechnicianMessage(id: string, message: string) {
  const booking = previewBookings.find((item) => item.id === id);
  if (!booking) throw new Error('Preview request was not found.');
  const cleanedMessage = message.trim();
  if (!cleanedMessage) throw new Error('Type a message before sending it.');
  addPreviewNotification(id, 'message', `Message from technician · ${booking.service}`, cleanedMessage);
}
