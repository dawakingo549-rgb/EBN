import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from '@/components/native';
import {
  assignTechnician, getAdminBookings, getDispatchBookings, listAvailableTechnicians, listTechnicianReviews,
  reviewTechnician, type BookingRow, type TechnicianOption, type TechnicianReview,
} from '@/lib/bookings';
import { assignPreviewTechnician, getPreviewAdminTechnicians, getPreviewAllAdminBookings, getPreviewDispatchBookings, getPreviewDispatchMatches, isPreviewMode, reviewPreviewTechnician, stopPreviewMode } from '@/lib/demo-mode';
import { supabase } from '@/lib/supabase';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';

type TechnicianFilter = 'All' | 'Pending' | 'Approved' | 'Needs changes';
type ClientInfo = { full_name: string | null; phone: string | null };

// BookingRow may not declare client_id, so read it safely.
function clientIdOf(booking: BookingRow): string {
  return ((booking as BookingRow & { client_id?: string }).client_id ?? '');
}

export default function AdminDispatchScreen() {
  const router = useRouter();
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [allBookings, setAllBookings] = useState<BookingRow[]>([]);
  const [technicians, setTechnicians] = useState<TechnicianReview[]>([]);
  const [matches, setMatches] = useState<Record<string, TechnicianOption[]>>({});
  const [clients, setClients] = useState<Record<string, ClientInfo>>({});
  const [confirmKey, setConfirmKey] = useState('');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [technicianFilter, setTechnicianFilter] = useState<TechnicianFilter>('All');
  const [technicianSearch, setTechnicianSearch] = useState('');
  const [requestSearch, setRequestSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);
  const pendingReviews = technicians.filter((technician) => !technician.technician_approved && technician.technician_review_status === 'Pending').length;
  const approvedTechnicians = technicians.filter((technician) => technician.technician_approved).length;
  const activeRepairs = allBookings.filter((booking) => !['Request Received', 'Completed', 'Cancelled'].includes(booking.status)).length;
  const completedRepairs = allBookings.filter((booking) => booking.status === 'Completed').length;
  const visibleTechnicians = technicians.filter((technician) => {
    const matchesFilter = technicianFilter === 'All'
      || (technicianFilter === 'Approved' && technician.technician_approved)
      || (technicianFilter === 'Pending' && !technician.technician_approved && technician.technician_review_status === 'Pending')
      || (technicianFilter === 'Needs changes' && technician.technician_review_status === 'Rejected');
    const haystack = `${technician.full_name} ${technician.technician_services.join(' ')} ${technician.service_area}`.toLowerCase();
    return matchesFilter && haystack.includes(technicianSearch.trim().toLowerCase());
  });
  const visibleBookings = bookings.filter((booking) => `${booking.service} ${booking.brand} ${booking.model ?? ''} ${booking.problem} ${booking.address}`.toLowerCase().includes(requestSearch.trim().toLowerCase()));

  const load = useCallback(async (preserveMessage = false) => {
    setLoading(true);
    if (!preserveMessage) {
      setMessage('');
      setIsError(false);
    }
    try {
      if (isPreviewMode()) {
        const requests = getPreviewDispatchBookings();
        const allRequests = getPreviewAllAdminBookings();
        const profiles = getPreviewAdminTechnicians();
        const available = requests.map((booking) => [booking.id, getPreviewDispatchMatches(booking.service, booking.address)] as const);
        setBookings(requests);
        setAllBookings(allRequests);
        setTechnicians(profiles);
        setMatches(Object.fromEntries(available));
        return;
      }
      const [requests, profiles, allRequests] = await Promise.all([getDispatchBookings(), listTechnicianReviews(), getAdminBookings()]);
      const available = await Promise.all(requests.map(async (booking) => [booking.id, await listAvailableTechnicians(booking.service, booking.appointment_date, booking.appointment_time, booking.address)] as const));

      // Customer name and phone for each waiting request (admins may read profiles).
      const clientIds = Array.from(new Set(requests.map((booking) => clientIdOf(booking)).filter(Boolean)));
      if (clientIds.length && supabase) {
        const { data } = await supabase.from('profiles').select('id, full_name, phone').in('id', clientIds);
        setClients(Object.fromEntries((data ?? []).map((profile) => [
          profile.id as string,
          { full_name: profile.full_name as string | null, phone: profile.phone as string | null },
        ])));
      }

      setBookings(requests);
      setAllBookings(allRequests);
      setTechnicians(profiles);
      setMatches(Object.fromEntries(available));
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : 'Could not load dispatch information.');
    } finally { setLoading(false); }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function approveTechnician(id: string, approved: boolean) {
    const note = (reviewNotes[id] ?? '').trim();
    if (!approved && !note) {
      setIsError(true);
      setMessage('Add a short review note before rejecting a profile or removing approval.');
      return;
    }
    setBusyId(id);
    setMessage('');
    try {
      if (isPreviewMode()) reviewPreviewTechnician(id, approved, note);
      else await reviewTechnician(id, approved, note);
      setIsError(false);
      setMessage(isPreviewMode()
        ? approved ? 'Sample technician approved in preview. No account or database record changed.' : 'Sample technician rejected in preview. No account or database record changed.'
        : approved ? 'Technician approved. They can now mark availability and receive matching requests.' : 'Technician approval removed. They are no longer available for assignment.');
      await load(true);
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : 'Could not update technician approval.');
    } finally { setBusyId(''); }
  }

  // Explains, per approved technician, why they cannot take this request.
  function whyNoMatch(booking: BookingRow): string[] {
    const address = booking.address.toLowerCase();
    const approved = technicians.filter((technician) => technician.technician_approved);
    if (approved.length === 0) return ['No approved technicians yet. Approve one in the list above.'];
    return approved.map((technician) => {
      if (!technician.technician_services.includes(booking.service)) {
        return `${technician.full_name}: does not list "${booking.service}" (has: ${technician.technician_services.join(', ') || 'none'}).`;
      }
      const area = technician.service_area.trim().toLowerCase();
      if (area && !address.includes(area)) {
        return `${technician.full_name}: service area "${technician.service_area}" is not in this address.`;
      }
      return `${technician.full_name}: matches the service and area, but is switched unavailable or already booked on ${booking.appointment_date} ${booking.appointment_time}.`;
    });
  }

  async function assign(booking: BookingRow, technician: TechnicianOption) {
    setBusyId(booking.id);
    setMessage('');
    try {
      if (isPreviewMode()) assignPreviewTechnician(booking.id, technician.id);
      else await assignTechnician(booking.id, technician.id);
      setIsError(false);
      setMessage(isPreviewMode() ? `${technician.full_name} was assigned in preview mode. No one was notified.` : `${technician.full_name} was assigned to ${booking.service}. The customer and technician have been notified.`);
      await load(true);
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : 'Could not assign this technician.');
    } finally { setBusyId(''); }
  }

  async function signOut() {
    if (isPreviewMode()) {
      stopPreviewMode();
      router.replace('/');
      return;
    }
    const { error } = await supabase?.auth.signOut() ?? { error: new Error('Database not connected.') };
    if (error) { setIsError(true); setMessage(error.message); return; }
    router.replace('/');
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
        <View><Text style={styles.eyebrow}>EBN ADMIN</Text><Text style={styles.title}>Technician dispatch</Text></View>
          <View style={styles.headerActions}>
            {!isPreviewMode() ? <Pressable style={styles.secondary} onPress={() => router.replace('/home')}><Text style={styles.secondaryText}>Home</Text></Pressable> : null}
            <Pressable style={styles.secondary} onPress={() => void signOut()}><Text style={styles.secondaryText}>{isPreviewMode() ? 'Exit preview' : 'Sign out'}</Text></Pressable>
          </View>
        </View>
        <Text style={styles.subtitle}>Review technician applications, then assign each service request to a qualified available technician. A customer preference is considered first, while you confirm the final assignment.</Text>
        {isPreviewMode() ? <Text style={styles.previewBanner}>Preview mode · Sample technicians and requests only. Approvals and assignments stay on this device.</Text> : null}
        <View style={styles.summaryRow}>
          <SummaryCard value={String(bookings.length)} label="Requests to assign" />
          <SummaryCard value={String(activeRepairs)} label="Active repairs" />
          <SummaryCard value={String(pendingReviews)} label="Profiles to review" />
          <SummaryCard value={String(approvedTechnicians)} label="Approved technicians" />
          <SummaryCard value={String(completedRepairs)} label="Completed" />
        </View>
        {message ? <Text accessibilityRole="alert" style={[styles.message, isError && styles.error]}>{message}</Text> : null}
        {loading ? <ActivityIndicator color="#1768E8" style={styles.loader} /> : null}

        <Text style={styles.section}>Technician approval</Text>
        {!loading && technicians.length === 0 ? <Text style={styles.empty}>No technician accounts yet.</Text> : null}
        {technicians.length > 0 ? <TextInput style={styles.searchInput} value={technicianSearch} onChangeText={setTechnicianSearch} placeholder="Search by name, service, or area" placeholderTextColor="#8491A5" accessibilityLabel="Search technicians" /> : null}
        {technicians.length > 0 ? (
          <View style={styles.filterRow}>
            {(['All', 'Pending', 'Approved', 'Needs changes'] as TechnicianFilter[]).map((filter) => (
              <FilterChip key={filter} label={filter} selected={technicianFilter === filter} onPress={() => setTechnicianFilter(filter)} />
            ))}
          </View>
        ) : null}
        {!loading && technicians.length > 0 && visibleTechnicians.length === 0 ? <Text style={styles.empty}>No technician profiles match this search.</Text> : null}
        {visibleTechnicians.map((technician) => (
          <View key={technician.id} style={styles.card}>
            <View style={styles.profileHeader}>
              <View style={styles.avatar}>
                {technician.technician_avatar_url ? <Image source={{ uri: technician.technician_avatar_url }} style={styles.avatarImage} contentFit="cover" /> : <Text style={styles.avatarLetter}>{technician.full_name?.charAt(0).toUpperCase() || 'T'}</Text>}
              </View>
              <View style={styles.profileHeading}>
                <View style={styles.titleRow}><Text style={styles.cardTitle}>{technician.full_name || 'Technician'}</Text><Text style={technician.technician_approved ? styles.approved : technician.technician_review_status === 'Rejected' ? styles.rejected : styles.pending}>{technician.technician_approved ? 'EBN approved' : technician.technician_review_status === 'Rejected' ? 'Changes requested' : 'Pending review'}</Text></View>
                <Text style={styles.detail}>{technician.years_experience} years’ experience · {technician.service_area || 'Service area not set'}</Text>
              </View>
            </View>
            <Text style={styles.detail}>{technician.technician_services.length ? technician.technician_services.join(', ') : 'No service specialties entered'}</Text>
            {technician.technician_bio ? <Text style={styles.detail}>{technician.technician_bio}</Text> : null}
            {technician.technician_certifications.length ? <Text style={styles.qualification}>Qualifications · {technician.technician_certifications.join(' · ')}</Text> : <Text style={styles.detail}>No certificates or qualifications listed.</Text>}
            {technician.technician_approved_at ? <Text style={styles.approvalDate}>With EBN since {new Date(technician.technician_approved_at).toLocaleDateString()}</Text> : null}
            {technician.technician_review_note ? <Text style={styles.reviewNote}>Review note · {technician.technician_review_note}</Text> : null}
            {!technician.technician_approved ? <TextInput style={[styles.input, styles.reviewInput]} value={reviewNotes[technician.id] ?? ''} onChangeText={(value) => setReviewNotes((current) => ({ ...current, [technician.id]: value }))} placeholder="Review note for the technician (required if rejecting)" placeholderTextColor="#8491A5" multiline maxLength={300} /> : null}
            {technician.technician_approved ? (
              <Pressable style={[styles.secondary, styles.removeApproval]} onPress={() => void approveTechnician(technician.id, false)} disabled={busyId === technician.id}>
                {busyId === technician.id ? <ActivityIndicator color="#1768E8" /> : <Text style={styles.secondaryText}>Remove Approval</Text>}
              </Pressable>
            ) : (
              <View style={styles.reviewActions}>
                <Pressable style={styles.rejectButton} onPress={() => void approveTechnician(technician.id, false)} disabled={busyId === technician.id || !(reviewNotes[technician.id] ?? '').trim()}>
                  {busyId === technician.id ? <ActivityIndicator color="#B42318" /> : <Text style={styles.rejectText}>Reject</Text>}
                </Pressable>
                <Pressable style={[styles.button, styles.approveButton, (!technician.technician_bio.trim() || technician.technician_services.length === 0 || !technician.service_area.trim()) && styles.buttonDisabled]} onPress={() => void approveTechnician(technician.id, true)} disabled={busyId === technician.id || !technician.technician_bio.trim() || technician.technician_services.length === 0 || !technician.service_area.trim()}>
                  {busyId === technician.id ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>{technician.technician_bio.trim() && technician.technician_services.length > 0 && technician.service_area.trim() ? 'Approve Technician' : 'Complete profile before approval'}</Text>}
                </Pressable>
              </View>
            )}
          </View>
        ))}

        <Text style={styles.section}>Requests awaiting assignment</Text>
        {!loading && bookings.length === 0 ? <Text style={styles.empty}>There are no new service requests to assign.</Text> : null}
        {bookings.length > 0 ? <TextInput style={styles.searchInput} value={requestSearch} onChangeText={setRequestSearch} placeholder="Search service, brand, issue, or location" placeholderTextColor="#8491A5" accessibilityLabel="Search requests awaiting assignment" /> : null}
        {!loading && bookings.length > 0 && visibleBookings.length === 0 ? <Text style={styles.empty}>No requests match this search.</Text> : null}
        {visibleBookings.map((booking) => {
          const choices = matches[booking.id] ?? [];
          const preferenceFirst = [...choices].sort((a, b) => Number(b.id === booking.preferred_technician_id) - Number(a.id === booking.preferred_technician_id));
          const client = clients[clientIdOf(booking)];
          return (
            <View key={booking.id} style={styles.card}>
              <Text style={styles.cardTitle}>{booking.service}</Text>
              <Text style={styles.detail}>{booking.brand}{booking.model ? ` · ${booking.model}` : ''}</Text>
              <Text style={styles.detail}>Problem: {booking.problem}</Text>
              <Text style={styles.detail}>Appointment: {booking.appointment_date} · {booking.appointment_time}</Text>
              <Text style={styles.detail}>Location: {booking.address}</Text>
              <Text style={styles.detail}>Customer: {client?.full_name || 'Name not set'} · {client?.phone || 'No phone on file'}</Text>
              <Text style={styles.preference}>Customer preference: {booking.preferred_technician_id ? technicians.find((item) => item.id === booking.preferred_technician_id)?.full_name ?? 'Preferred technician is not currently eligible' : 'No preference'}</Text>
              {preferenceFirst.length === 0 ? (
                <View>
                  <Text style={styles.empty}>No technician can take this request. Reasons:</Text>
                  {whyNoMatch(booking).map((reason) => <Text key={reason} style={styles.detail}>• {reason}</Text>)}
                </View>
              ) : null}
              {preferenceFirst.map((technician) => {
                const key = `${booking.id}:${technician.id}`;
                const confirming = confirmKey === key;
                return (
                  <View key={technician.id} style={styles.match}>
                    <View style={styles.matchHeader}>
                      <View style={styles.matchAvatar}>{technician.technician_avatar_url ? <Image source={{ uri: technician.technician_avatar_url }} style={styles.matchAvatarImage} contentFit="cover" /> : <Text style={styles.avatarLetter}>{technician.full_name?.charAt(0).toUpperCase() || 'T'}</Text>}</View>
                      <View style={styles.matchCopy}>
                        <View style={styles.titleRow}><Text style={styles.matchName}>{technician.full_name}</Text>{booking.preferred_technician_id === technician.id ? <Text style={styles.preferenceTag}>Customer preference</Text> : null}</View>
                        <Text style={styles.detail}>{technician.years_experience} years · {technician.service_area || 'All areas'}</Text>
                        {technician.technician_bio ? <Text style={styles.detail}>{technician.technician_bio}</Text> : null}
                      </View>
                    </View>
                    <Pressable
                      style={styles.secondary}
                      disabled={busyId === booking.id}
                      onPress={() => {
                        if (!confirming) { setConfirmKey(key); return; }
                        setConfirmKey('');
                        void assign(booking, technician);
                      }}
                    >
                      {busyId === booking.id ? <ActivityIndicator color="#1768E8" /> : <Text style={styles.secondaryText}>{confirming ? `Tap again to confirm ${technician.full_name}` : `Assign ${technician.full_name}`}</Text>}
                    </Pressable>
                  </View>
                );
              })}
            </View>
          );
        })}

        <Text style={styles.section}>Recently assigned and completed</Text>
        {allBookings.filter((booking) => !bookings.some((queueItem) => queueItem.id === booking.id)).length === 0
          ? <Text style={styles.empty}>Assigned repairs and completed requests will appear here.</Text>
          : allBookings.filter((booking) => !bookings.some((queueItem) => queueItem.id === booking.id)).slice(0, 5).map((booking) => {
            const assignedName = technicians.find((technician) => technician.id === booking.assigned_technician_id)?.full_name;
            return (
              <View key={booking.id} style={styles.recentCard}>
                <View style={styles.titleRow}>
                  <Text style={styles.cardTitle}>{booking.service}</Text>
                  <Text style={styles.recentStatus}>{booking.status}</Text>
                </View>
                <Text style={styles.detail}>{booking.brand}{booking.model ? ` · ${booking.model}` : ''} · {booking.appointment_date}</Text>
                <Text style={styles.detail}>Technician · {assignedName || 'Assignment pending'}</Text>
                {booking.quotation_status === 'awaiting_approval' ? <Text style={styles.recentNote}>Estimate waiting for customer approval</Text> : null}
              </View>
            );
          })}
        <Pressable style={styles.reload} onPress={() => void load()}><Text style={styles.secondaryText}>Refresh dispatch list</Text></Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function SummaryCard({ value, label }: { value: string; label: string }) {
  return <View style={styles.summaryCard}><Text style={styles.summaryValue}>{value}</Text><Text style={styles.summaryLabel}>{label}</Text></View>;
}

function FilterChip({ label, selected, onPress }: { label: TechnicianFilter; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} style={[styles.filterChip, selected && styles.filterChipSelected]} onPress={onPress}>
      <Text style={[styles.filterChipText, selected && styles.filterChipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F5F8FC' }, content: { padding: 20, paddingBottom: 40 },
  header: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: 8, rowGap: 6, marginTop: 8 }, headerActions: { flexDirection: 'row', gap: 8 },
  eyebrow: { color: '#1768E8', fontSize: 11, fontWeight: '800', letterSpacing: 1 }, title: { color: '#14284B', fontSize: 25, fontWeight: '800', marginTop: 5 },
  subtitle: { color: '#64748B', fontSize: 14, lineHeight: 21, marginTop: 12, marginBottom: 14 }, previewBanner: { color: '#164A86', backgroundColor: '#E5F1FF', borderRadius: 12, padding: 12, fontSize: 12, lineHeight: 18, marginBottom: 12 }, section: { color: '#14284B', fontSize: 19, fontWeight: '800', marginTop: 22, marginBottom: 12 },
  summaryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 15 }, summaryCard: { flexBasis: '30%', flexGrow: 1, minHeight: 72, justifyContent: 'center', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E0E8F2', borderRadius: 15, paddingHorizontal: 11, paddingVertical: 10 }, summaryValue: { color: '#14284B', fontSize: 22, fontWeight: '800' }, summaryLabel: { color: '#64748B', fontSize: 10, lineHeight: 14, marginTop: 3 },
  searchInput: { minHeight: 44, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#DDE6F1', borderRadius: 12, paddingHorizontal: 12, color: '#14284B', fontSize: 12, marginBottom: 10 }, filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 9 }, filterChip: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 17, backgroundColor: '#E9EFF7' }, filterChipSelected: { backgroundColor: '#081B3B' }, filterChipText: { color: '#64748B', fontSize: 11, fontWeight: '700' }, filterChipTextSelected: { color: '#FFFFFF' },
  loader: { marginVertical: 24 }, message: { color: '#17603A', backgroundColor: '#E2F5E9', borderRadius: 12, padding: 12, fontSize: 13, lineHeight: 18 }, error: { color: '#B42318', backgroundColor: '#FEE4E2' },
  empty: { color: '#64748B', fontSize: 13, lineHeight: 19, paddingVertical: 9 }, card: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E0E8F2', borderRadius: 18, padding: 16, marginBottom: 12 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }, cardTitle: { color: '#14284B', fontSize: 16, fontWeight: '800', flex: 1 }, detail: { color: '#64748B', fontSize: 12, lineHeight: 18, marginTop: 7 },
  profileHeader: { flexDirection: 'row', alignItems: 'center', gap: 11 }, profileHeading: { flex: 1 }, avatar: { width: 50, height: 50, borderRadius: 25, overflow: 'hidden', backgroundColor: '#DCEBFF', alignItems: 'center', justifyContent: 'center' }, avatarImage: { width: 50, height: 50 }, avatarLetter: { color: '#1768E8', fontSize: 19, fontWeight: '800' },
  approved: { color: '#168544', fontSize: 10, fontWeight: '800' }, pending: { color: '#8A5B00', fontSize: 10, fontWeight: '800' }, rejected: { color: '#B42318', fontSize: 10, fontWeight: '800' }, preference: { color: '#1768E8', fontSize: 12, fontWeight: '700', marginTop: 12 }, qualification: { color: '#35445D', fontSize: 11, lineHeight: 16, marginTop: 9 }, approvalDate: { color: '#168544', fontSize: 11, fontWeight: '700', marginTop: 8 }, reviewNote: { color: '#805400', backgroundColor: '#FFF5D8', borderRadius: 10, padding: 10, fontSize: 11, lineHeight: 16, marginTop: 10 },
  input: { minHeight: 42, backgroundColor: '#F8FAFD', borderWidth: 1, borderColor: '#DDE6F1', borderRadius: 11, paddingHorizontal: 11, paddingVertical: 9, color: '#14284B', fontSize: 11 }, reviewInput: { minHeight: 58, marginTop: 12, textAlignVertical: 'top' }, reviewActions: { flexDirection: 'row', alignItems: 'stretch', gap: 9, marginTop: 2 },
  match: { borderTopWidth: 1, borderTopColor: '#E9EEF5', paddingTop: 12, marginTop: 12 }, matchHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 }, matchAvatar: { width: 42, height: 42, borderRadius: 21, overflow: 'hidden', backgroundColor: '#DCEBFF', alignItems: 'center', justifyContent: 'center' }, matchAvatarImage: { width: 42, height: 42 }, matchCopy: { flex: 1 }, matchName: { color: '#14284B', fontSize: 14, fontWeight: '700', flex: 1 }, preferenceTag: { color: '#1768E8', fontSize: 10, fontWeight: '800' },
  recentCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E0E8F2', borderRadius: 15, padding: 14, marginBottom: 9 }, recentStatus: { color: '#1768E8', backgroundColor: '#E5F1FF', borderRadius: 10, overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 5, fontSize: 10, fontWeight: '800' }, recentNote: { color: '#805400', fontSize: 11, fontWeight: '700', marginTop: 8 },
  button: { minHeight: 44, borderRadius: 12, backgroundColor: '#1768E8', alignItems: 'center', justifyContent: 'center', marginTop: 13, paddingHorizontal: 10 }, approveButton: { flex: 1 }, buttonDisabled: { backgroundColor: '#AEBBCB' }, buttonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800', textAlign: 'center' }, rejectButton: { minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: '#D92D20', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, marginTop: 13 }, rejectText: { color: '#B42318', fontSize: 12, fontWeight: '800' }, removeApproval: { borderColor: '#D92D20' },
  secondary: { minHeight: 40, borderRadius: 12, borderWidth: 1, borderColor: '#1768E8', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, marginTop: 10 }, secondaryText: { color: '#1768E8', fontSize: 12, fontWeight: '800' }, reload: { alignSelf: 'center', padding: 14 },
});