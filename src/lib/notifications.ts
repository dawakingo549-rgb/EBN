import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  addPreviewTechnicianMessage,
  getPreviewNotifications,
  isPreviewMode,
  markPreviewNotificationRead,
  type PreviewNotification,
} from '@/lib/demo-mode';

export type AppNotification = PreviewNotification;

function getConfiguredClient() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured yet. Add the project URL and publishable key to the .env file.');
  }
  return supabase;
}

export async function getMyNotifications(): Promise<AppNotification[]> {
  if (isPreviewMode()) return getPreviewNotifications();

  const client = getConfiguredClient();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) throw new Error('Sign in to view your notifications.');

  const { data, error } = await client
    .from('notifications')
    .select('id, booking_id, kind, title, body, is_read, created_at')
    .eq('recipient_id', user.id)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) throw new Error(error.message);
  return (data ?? []) as AppNotification[];
}

export async function markMyNotificationRead(id: string): Promise<void> {
  if (isPreviewMode()) {
    markPreviewNotificationRead(id);
    return;
  }

  const client = getConfiguredClient();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) throw new Error('Sign in to update notifications.');

  const { error } = await client
    .from('notifications')
    .update({ is_read: true })
    .eq('id', id)
    .eq('recipient_id', user.id);
  if (error) throw new Error(error.message);
}

export async function sendTechnicianMessage(bookingId: string, message: string): Promise<void> {
  if (isPreviewMode()) {
    addPreviewTechnicianMessage(bookingId, message);
    return;
  }

  const cleanedMessage = message.trim();
  if (!cleanedMessage) throw new Error('Type a message before sending it.');
  const { error } = await getConfiguredClient().rpc('send_technician_message', {
    p_booking_id: bookingId,
    p_message: cleanedMessage,
  });
  if (error) throw new Error(error.message);
}
