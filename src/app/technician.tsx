import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from '@/components/native';
import { PaymentConfirm } from '@/components/payment-confirm';
import { TechnicianNav } from '@/components/technician-nav';
import { advanceTechnicianBooking, getAssignedBookings, submitTechnicianEstimate, type BookingRow } from '@/lib/bookings';
import { isPreviewMode, stopPreviewMode } from '@/lib/demo-mode';
import { sendTechnicianMessage } from '@/lib/notifications';
import { supabase } from '@/lib/supabase';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';

export default function TechnicianScreen() {
  const router = useRouter();
  const [jobs, setJobs] = useState<BookingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');
  const [diagnoses, setDiagnoses] = useState<Record<string, string>>({});
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [messageDrafts, setMessageDrafts] = useState<Record<string, string>>({});
  const [sendingMessageId, setSendingMessageId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState('');
  const [actionMessageIsSuccess, setActionMessageIsSuccess] = useState(false);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setJobs(await getAssignedBookings());
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load assigned requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void loadJobs(); }, [loadJobs]));

  async function advanceJob(job: BookingRow) {
    const nextStatus = job.status === 'Diagnosis' && job.quotation_status === 'approved'
      ? 'In Progress'
      : job.status === 'In Progress'
        ? 'Repair Completed'
        : null;
    if (!nextStatus) return;
    setRefreshingId(job.id);
    setActionMessage('');
    setActionMessageIsSuccess(false);
    try {
      await advanceTechnicianBooking(job.id, nextStatus);
      await loadJobs();
    } catch (error) {
      setActionMessage(error instanceof Error ? error.message : 'Could not update request. Please try again.');
    } finally {
      setRefreshingId(null);
    }
  }

  async function sendEstimate(job: BookingRow) {
    const diagnosis = (diagnoses[job.id] ?? job.diagnosis ?? '').trim();
    const amountText = amounts[job.id] ?? (job.estimated_amount == null ? '' : String(job.estimated_amount));
    const amount = Number(amountText);
    if (!diagnosis) {
      setActionMessageIsSuccess(false);
      setActionMessage(`Enter the diagnosis for ${job.service} before sending an estimate.`);
      return;
    }
    if (!amountText.trim() || !Number.isFinite(amount) || amount < 0) {
      setActionMessageIsSuccess(false);
      setActionMessage(`Enter a valid estimated price for ${job.service}.`);
      return;
    }
    setRefreshingId(job.id);
    setActionMessage('');
    setActionMessageIsSuccess(false);
    try {
      await submitTechnicianEstimate(job.id, diagnosis, amount);
      await loadJobs();
      setActionMessageIsSuccess(true);
      setActionMessage('Estimate sent to the customer for approval.');
    } catch (error) {
      setActionMessageIsSuccess(false);
      setActionMessage(error instanceof Error ? error.message : 'Could not send the estimate. Please try again.');
    } finally {
      setRefreshingId(null);
    }
  }

  async function sendCustomerMessage(job: BookingRow) {
    const message = (messageDrafts[job.id] ?? '').trim();
    if (!message) {
      setActionMessageIsSuccess(false);
      setActionMessage('Write a message before sending it to the customer.');
      return;
    }
    setSendingMessageId(job.id);
    setActionMessage('');
    setActionMessageIsSuccess(false);
    try {
      await sendTechnicianMessage(job.id, message);
      setMessageDrafts((current) => ({ ...current, [job.id]: '' }));
      setActionMessageIsSuccess(true);
      setActionMessage('Message sent. It will appear in the customer’s Notifications tab.');
    } catch (error) {
      setActionMessage(error instanceof Error ? error.message : 'Could not send the message. Please try again.');
    } finally {
      setSendingMessageId(null);
    }
  }

  async function signOut() {
    if (isPreviewMode()) {
      stopPreviewMode();
      router.replace('/');
      return;
    }
    try {
      const { error } = await supabase?.auth.signOut() ?? { error: new Error('Database not connected.') };
      if (error) throw error;
      router.replace('/');
    } catch (error) {
      setActionMessage(error instanceof Error ? error.message : 'Could not sign out.');
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>EBN TECHNICIAN</Text>
            <Text style={styles.title}>Assigned Requests</Text>
          </View>
          <Pressable style={styles.signOut} onPress={signOut}><Text style={styles.signOutText}>{isPreviewMode() ? 'Exit preview' : 'Sign out'}</Text></Pressable>
        </View>

        {isPreviewMode() ? (
          <Text style={styles.previewNotice}>Preview mode · Actions update sample data only. Nothing is sent to Supabase.</Text>
        ) : null}

        <Text style={styles.subtitle}>Requests assigned to your technician account appear here.</Text>

        {actionMessage ? <Text accessibilityRole="alert" style={[styles.actionMessage, actionMessageIsSuccess && styles.actionSuccess]}>{actionMessage}</Text> : null}
        {loading ? <ActivityIndicator color="#1768E8" style={styles.loader} /> : null}
        {loadError ? <Text style={styles.error}>{loadError}</Text> : null}
        {!loading && !loadError && jobs.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No requests assigned</Text>
            <Text style={styles.emptyText}>When an administrator assigns a request to your account, it will show up here.</Text>
          </View>
        ) : null}

        {jobs.map((job) => {
          const canSendEstimate = (job.status === 'Technician Assigned' && job.quotation_status === 'not_sent')
            || (job.status === 'Estimate Declined' && job.quotation_status === 'declined');
          const nextStatus = job.status === 'Diagnosis' && job.quotation_status === 'approved'
            ? 'In Progress'
            : job.status === 'In Progress'
              ? 'Repair Completed'
              : null;
          // payment_status and paid_method are new columns; read them safely.
          const payment = job as BookingRow & { payment_status?: string; paid_method?: string | null };
          const isPaid = payment.payment_status === 'paid';
          return (
            <View key={job.id} style={styles.card}>
              <View style={styles.jobHeading}>
                <Text style={styles.service}>{job.service}</Text>
                <Text style={styles.status}>{job.status}</Text>
              </View>
              <Text style={styles.meta}>{job.brand}{job.model ? ` · ${job.model}` : ''}</Text>
              <Text style={styles.detail}>Problem: {job.problem}</Text>
              <Text style={styles.detail}>Appointment: {job.appointment_date} · {job.appointment_time}</Text>
              <Text style={styles.detail}>Location: {job.address}</Text>
              {canSendEstimate ? (
                <View style={styles.quoteForm}>
                  <Text style={styles.formTitle}>Diagnosis & estimate</Text>
                  <TextInput
                    style={[styles.input, styles.diagnosisInput]}
                    value={diagnoses[job.id] ?? job.diagnosis ?? ''}
                    onChangeText={(value) => setDiagnoses((current) => ({ ...current, [job.id]: value }))}
                    placeholder="Describe the issue and recommended repair"
                    placeholderTextColor="#8491A5"
                    multiline
                    textAlignVertical="top"
                  />
                  <TextInput
                    style={styles.input}
                    value={amounts[job.id] ?? (job.estimated_amount == null ? '' : String(job.estimated_amount))}
                    onChangeText={(value) => setAmounts((current) => ({ ...current, [job.id]: value.replace(/[^0-9.]/g, '') }))}
                    placeholder="Estimated amount (ETB)"
                    placeholderTextColor="#8491A5"
                    keyboardType="decimal-pad"
                  />
                  <Pressable style={styles.button} onPress={() => void sendEstimate(job)} disabled={refreshingId === job.id}>
                    {refreshingId === job.id ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>Send Estimate for Approval</Text>}
                  </Pressable>
                </View>
              ) : null}
              {job.quotation_status === 'awaiting_approval' ? (
                <Text style={styles.waiting}>Estimate sent · Waiting for customer approval</Text>
              ) : null}
              {job.quotation_status === 'approved' ? (
                <Text style={styles.approved}>Customer approved the estimate.</Text>
              ) : null}
              {job.quotation_status === 'declined' ? (
                <Text style={styles.declined}>Customer declined the estimate. You can revise and resend it.</Text>
              ) : null}
              {nextStatus ? (
                <Pressable style={styles.button} onPress={() => void advanceJob(job)} disabled={refreshingId === job.id}>
                  {refreshingId === job.id ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>{nextStatus === 'In Progress' ? 'Start Repair' : 'Mark Repair Completed'}</Text>}
                </Pressable>
              ) : null}
              {job.status !== 'Repair Completed' && job.status !== 'Completed' && job.status !== 'Cancelled' ? (
                <View style={styles.messageForm}>
                  <Text style={styles.formTitle}>Message the customer</Text>
                  <TextInput
                    style={[styles.input, styles.messageInput]}
                    value={messageDrafts[job.id] ?? ''}
                    onChangeText={(value) => setMessageDrafts((current) => ({ ...current, [job.id]: value }))}
                    placeholder="Send an appointment or repair update"
                    placeholderTextColor="#8491A5"
                    multiline
                    textAlignVertical="top"
                    maxLength={1000}
                  />
                  <Pressable style={styles.secondaryButton} onPress={() => void sendCustomerMessage(job)} disabled={sendingMessageId === job.id}>
                    {sendingMessageId === job.id ? <ActivityIndicator color="#1768E8" /> : <Text style={styles.secondaryButtonText}>Send Message</Text>}
                  </Pressable>
                </View>
              ) : null}
              {job.status === 'Repair Completed' && !isPaid ? (
                <View>
                  <Text style={styles.completed}>Repair marked complete. Confirm payment to close this request.</Text>
                  <PaymentConfirm
                    bookingId={job.id}
                    amount={job.estimated_amount}
                    onDone={() => {
                      setActionMessageIsSuccess(true);
                      setActionMessage('Payment confirmed. The request is now completed.');
                      void loadJobs();
                    }}
                  />
                </View>
              ) : null}
              {job.status === 'Completed' ? (
                <Text style={styles.completed}>Completed · Paid{payment.paid_method ? ` by ${payment.paid_method}` : ''}</Text>
              ) : null}
            </View>
          );
        })}
      </ScrollView>
      <TechnicianNav active="Requests" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F5F8FC' },
  content: { flexGrow: 1, padding: 20, paddingBottom: 32 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  eyebrow: { color: '#1768E8', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  title: { color: '#14284B', fontSize: 25, fontWeight: '800', marginTop: 5 },
  signOut: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E0E8F2', borderRadius: 14, paddingHorizontal: 13, paddingVertical: 10 },
  signOutText: { color: '#1768E8', fontSize: 12, fontWeight: '700' },
  subtitle: { color: '#8491A5', fontSize: 14, lineHeight: 21, marginTop: 8, marginBottom: 20 },
  previewNotice: { color: '#164A86', backgroundColor: '#E5F1FF', borderRadius: 12, padding: 12, fontSize: 12, lineHeight: 17, marginBottom: 14 },
  loader: { marginTop: 26 },
  error: { color: '#B42318', backgroundColor: '#FEE4E2', borderRadius: 12, padding: 14 },
  actionMessage: { color: '#A3261A', backgroundColor: '#FDE8E7', borderRadius: 12, padding: 12, marginBottom: 14, fontSize: 13, lineHeight: 18 },
  actionSuccess: { color: '#17603A', backgroundColor: '#E2F5E9' },
  emptyCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E0E8F2', borderRadius: 18, padding: 20, marginTop: 4 },
  emptyTitle: { color: '#14284B', fontSize: 17, fontWeight: '800' },
  emptyText: { color: '#8491A5', fontSize: 13, lineHeight: 19, marginTop: 8 },
  card: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E0E8F2', borderRadius: 18, padding: 16, marginBottom: 13 },
  jobHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  service: { color: '#14284B', fontSize: 16, fontWeight: '800', flex: 1 },
  status: { color: '#1768E8', backgroundColor: '#EAF2FF', borderRadius: 12, paddingHorizontal: 9, paddingVertical: 6, overflow: 'hidden', fontSize: 10, fontWeight: '700' },
  meta: { color: '#64748B', fontSize: 12, marginTop: 10 },
  detail: { color: '#64748B', fontSize: 12, lineHeight: 18, marginTop: 7 },
  quoteForm: { marginTop: 15, gap: 10 },
  messageForm: { borderTopWidth: 1, borderTopColor: '#E8EEF5', marginTop: 17, paddingTop: 15, gap: 10 },
  formTitle: { color: '#14284B', fontSize: 14, fontWeight: '800' },
  input: { minHeight: 46, backgroundColor: '#F8FAFD', borderWidth: 1, borderColor: '#DDE6F1', borderRadius: 12, paddingHorizontal: 12, color: '#14284B', fontSize: 13 },
  diagnosisInput: { minHeight: 92, paddingTop: 12 },
  messageInput: { minHeight: 76, paddingTop: 11 },
  button: { minHeight: 46, borderRadius: 13, backgroundColor: '#1768E8', alignItems: 'center', justifyContent: 'center', marginTop: 15 },
  buttonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  secondaryButton: { minHeight: 43, borderRadius: 12, borderWidth: 1, borderColor: '#1768E8', alignItems: 'center', justifyContent: 'center' },
  secondaryButtonText: { color: '#1768E8', fontSize: 13, fontWeight: '800' },
  completed: { color: '#168544', fontSize: 13, fontWeight: '700', marginTop: 15 },
  waiting: { color: '#8A5B00', backgroundColor: '#FFF5D8', borderRadius: 12, padding: 12, fontSize: 12, fontWeight: '700', marginTop: 15 },
  approved: { color: '#168544', fontSize: 12, fontWeight: '700', marginTop: 14 },
  declined: { color: '#B42318', fontSize: 12, fontWeight: '700', marginTop: 14 },
});