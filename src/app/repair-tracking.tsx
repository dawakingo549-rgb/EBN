import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from '@/components/native';
import { DeviceIcon } from '@/components/DeviceIcon';
import { getMyAssignedTechnician, respondToTechnicianEstimate, type AssignedTechnician } from '@/lib/bookings';
import { isPreviewMode } from '@/lib/demo-mode';

const trackingSteps = [
  { title: 'Request received', description: 'We received your service request.' },
  { title: 'Technician assigned', description: 'A technician has been assigned to your request.' },
  { title: 'Diagnosis', description: 'The technician will inspect the device and confirm the repair.' },
  { title: 'Repairing', description: 'Repair work is underway.' },
  { title: 'Completed', description: 'Your repair is complete.' },
];

function firstParam(value: string | string[] | undefined, fallback: string) {
  if (Array.isArray(value)) return value[0] || fallback;
  return value || fallback;
}

function currentStepIndex(status: string) {
  const value = status.toLowerCase();
  if (value === 'completed') return 4;
  if (value.includes('repair completed')) return 3;
  if (value.includes('repair') || value.includes('progress')) return 3;
  if (value.includes('approval') || value.includes('declined')) return 2;
  if (value.includes('diagnos') || value.includes('inspect')) return 2;
  if (value.includes('assign')) return 1;
  return 0;
}

export default function RepairTrackingScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    service?: string | string[];
    id?: string | string[];
    symbol?: string | string[];
    icon?: string | string[];
    date?: string | string[];
    time?: string | string[];
    address?: string | string[];
    status?: string | string[];
    brand?: string | string[];
    model?: string | string[];
    problem?: string | string[];
    diagnosis?: string | string[];
    estimated_amount?: string | string[];
    quotation_status?: string | string[];
  }>();

  const id = firstParam(params.id, '');
  const service = firstParam(params.service, 'Electronics Repair');
  const symbol = firstParam(params.symbol, 'tv');
  const icon = firstParam(params.icon, '🛠️');
  const date = firstParam(params.date, 'Date not provided');
  const time = firstParam(params.time, 'Time not provided');
  const address = firstParam(params.address, 'Address not provided');
  const [status, setStatus] = useState(firstParam(params.status, 'Request Received'));
  const brand = firstParam(params.brand, 'Not provided');
  const model = firstParam(params.model, '');
  const problem = firstParam(params.problem, 'Not provided');
  const diagnosis = firstParam(params.diagnosis, '');
  const estimatedAmount = firstParam(params.estimated_amount, '');
  const [quotationStatus, setQuotationStatus] = useState(firstParam(params.quotation_status, 'not_sent'));
  const [savingResponse, setSavingResponse] = useState(false);
  const [responseMessage, setResponseMessage] = useState('');
  const [assignedTechnician, setAssignedTechnician] = useState<AssignedTechnician | null>(null);
  const [technicianLoading, setTechnicianLoading] = useState(false);
  const activeStep = currentStepIndex(status);
  useEffect(() => {
    if (!id || isPreviewMode()) return;
    let active = true;
    setTechnicianLoading(true);
    void getMyAssignedTechnician(id)
      .then((technician) => { if (active) setAssignedTechnician(technician); })
      .catch((error: unknown) => { if (active) setResponseMessage(error instanceof Error ? error.message : 'Could not load the assigned technician.'); })
      .finally(() => { if (active) setTechnicianLoading(false); });
    return () => { active = false; };
  }, [id]);

  async function respondToEstimate(approved: boolean) {
    if (!id) {
      setResponseMessage('This request has no database record yet. Reopen it from My Requests.');
      return;
    }
    setSavingResponse(true);
    setResponseMessage('');
    try {
      await respondToTechnicianEstimate(id, approved);
      setQuotationStatus(approved ? 'approved' : 'declined');
      setStatus(approved ? 'Diagnosis' : 'Estimate Declined');
      setResponseMessage(approved ? 'Estimate approved. The technician can now begin the repair.' : 'Estimate declined. The technician may send a revised estimate.');
    } catch (error) {
      setResponseMessage(error instanceof Error ? error.message : 'Could not save your response. Please try again.');
    } finally {
      setSavingResponse(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable style={styles.backButton} onPress={() => router.canGoBack() ? router.back() : router.replace('/my-bookings' as Href)}>
          <Text style={styles.backText}>‹  My Requests</Text>
        </Pressable>

        <Text style={styles.title}>Repair Tracking</Text>
        <Text style={styles.subtitle}>Follow the progress of your service request.</Text>

        <View style={styles.summaryCard}>
          <View style={styles.summaryHeader}>
            <View style={styles.iconBox}>
              <DeviceIcon name={symbol} fallback={icon} size={34} />
            </View>
            <View style={styles.summaryInfo}>
              <Text style={styles.service}>{service}</Text>
              <Text style={styles.requestId}>Request · {date}</Text>
            </View>
          </View>
          <View style={styles.statusPill}><Text style={styles.statusText}>{status}</Text></View>
          <Text style={styles.summaryDetail}>{brand}{model ? ` · ${model}` : ''}</Text>
          <Text style={styles.summaryDetail}>{time}</Text>
        </View>

        <Text style={styles.sectionTitle}>Request progress</Text>
        <View style={styles.timelineCard}>
          {trackingSteps.map((step, index) => {
            const complete = index <= activeStep;
            const last = index === trackingSteps.length - 1;
            return (
              <View key={step.title} style={styles.stepRow}>
                <View style={styles.rail}>
                  <View style={[styles.stepDot, complete && styles.stepDotComplete]}>
                    {complete ? <Text style={styles.check}>✓</Text> : null}
                  </View>
                  {!last ? <View style={[styles.stepLine, index < activeStep && styles.stepLineComplete]} /> : null}
                </View>
                <View style={[styles.stepCopy, last && styles.lastStepCopy]}>
                  <Text style={[styles.stepTitle, complete && styles.stepTitleComplete]}>{step.title}</Text>
                  <Text style={styles.stepDescription}>{step.description}</Text>
                </View>
              </View>
            );
          })}
        </View>

        {diagnosis || estimatedAmount ? (
          <View style={styles.estimateCard}>
            <Text style={styles.sectionTitle}>Technician diagnosis & estimate</Text>
            {diagnosis ? <Text style={styles.estimateDiagnosis}>{diagnosis}</Text> : null}
            {estimatedAmount ? <Text style={styles.estimateAmount}>Estimated total: ETB {Number(estimatedAmount).toFixed(2)}</Text> : null}
            {quotationStatus === 'awaiting_approval' ? (
              <>
                <Text style={styles.quotePending}>Please review the estimate before repair work begins.</Text>
                <View style={styles.quoteButtons}>
                  <Pressable style={styles.approveButton} onPress={() => void respondToEstimate(true)} disabled={savingResponse}>
                    {savingResponse ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>Approve Estimate</Text>}
                  </Pressable>
                  <Pressable style={styles.declineButton} onPress={() => void respondToEstimate(false)} disabled={savingResponse}>
                    <Text style={styles.declineText}>Decline</Text>
                  </Pressable>
                </View>
              </>
            ) : null}
            {quotationStatus === 'approved' ? <Text style={styles.quoteApproved}>You approved this estimate.</Text> : null}
            {quotationStatus === 'declined' ? <Text style={styles.quoteDeclined}>You declined this estimate.</Text> : null}
            {responseMessage ? <Text accessibilityRole="alert" style={styles.responseMessage}>{responseMessage}</Text> : null}
          </View>
        ) : null}

        <Text style={styles.sectionTitle}>Service information</Text>
        <View style={styles.detailsCard}>
          <InfoRow label="Service location" value={address} />
          <InfoRow label="Problem described" value={problem} last />
        </View>

        <View style={styles.technicianCard}>
          <Text style={styles.technicianTitle}>Technician</Text>
          <Text style={styles.technicianName}>{technicianLoading ? 'Loading assignment…' : assignedTechnician?.full_name || (isPreviewMode() ? 'Preview sample · no real technician assigned' : 'Not assigned yet')}</Text>
          <Text style={styles.technicianNote}>
            {assignedTechnician ? `${assignedTechnician.years_experience} years of experience${assignedTechnician.phone ? ` · ${assignedTechnician.phone}` : ''}` : 'Your admin will assign an approved technician. If you requested a technician preference, the admin considers it when confirming the assignment.'}
          </Text>
          {assignedTechnician?.technician_bio ? <Text style={styles.technicianNote}>{assignedTechnician.technician_bio}</Text> : null}
        </View>

        <Pressable style={styles.button} onPress={() => router.replace('/my-bookings' as Href)}>
          <Text style={styles.buttonText}>Back to My Requests</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function InfoRow({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.infoRow, !last && styles.divider]}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F5F8FC' },
  content: { flexGrow: 1, padding: 20, paddingBottom: 32 },
  backButton: { alignSelf: 'flex-start', paddingVertical: 8, paddingRight: 14, marginBottom: 16 },
  backText: { color: '#1768E8', fontSize: 16, fontWeight: '700' },
  title: { color: '#14284B', fontSize: 28, fontWeight: '800' },
  subtitle: { color: '#8491A5', fontSize: 14, lineHeight: 21, marginTop: 6, marginBottom: 20 },
  summaryCard: { backgroundColor: '#081B3B', borderRadius: 20, padding: 18 },
  summaryHeader: { flexDirection: 'row', alignItems: 'center' },
  iconBox: { width: 58, height: 58, borderRadius: 16, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', marginRight: 13 },
  summaryInfo: { flex: 1 },
  service: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  requestId: { color: '#C6D3E7', fontSize: 12, marginTop: 5 },
  statusPill: { alignSelf: 'flex-start', borderRadius: 14, backgroundColor: '#173966', paddingHorizontal: 11, paddingVertical: 6, marginTop: 15 },
  statusText: { color: '#8DC5FF', fontSize: 12, fontWeight: '700' },
  summaryDetail: { color: '#D4DEEC', fontSize: 13, marginTop: 9 },
  estimateCard: { backgroundColor: '#FFFFFF', borderColor: '#E0E8F2', borderWidth: 1, borderRadius: 18, padding: 16, marginTop: 22 },
  sectionTitle: { color: '#14284B', fontSize: 19, fontWeight: '800', marginTop: 24, marginBottom: 12 },
  estimateDiagnosis: { color: '#344563', fontSize: 14, lineHeight: 21 },
  estimateAmount: { color: '#14284B', fontSize: 17, fontWeight: '800', marginTop: 12 },
  quotePending: { color: '#8A5B00', fontSize: 12, lineHeight: 18, marginTop: 12 },
  quoteButtons: { flexDirection: 'row', gap: 10, marginTop: 14 },
  approveButton: { minHeight: 46, flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1768E8', borderRadius: 13, paddingHorizontal: 10 },
  declineButton: { minHeight: 46, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#D7E0EC', borderRadius: 13, paddingHorizontal: 16 },
  declineText: { color: '#52647E', fontSize: 13, fontWeight: '700' },
  quoteApproved: { color: '#168544', fontSize: 13, fontWeight: '700', marginTop: 12 },
  quoteDeclined: { color: '#B42318', fontSize: 13, fontWeight: '700', marginTop: 12 },
  responseMessage: { color: '#52647E', fontSize: 12, lineHeight: 17, marginTop: 12 },
  timelineCard: { backgroundColor: '#FFFFFF', borderColor: '#E0E8F2', borderWidth: 1, borderRadius: 18, paddingHorizontal: 16, paddingTop: 17 },
  stepRow: { minHeight: 76, flexDirection: 'row' },
  rail: { width: 28, alignItems: 'center' },
  stepDot: { width: 23, height: 23, borderRadius: 12, borderWidth: 2, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  stepDotComplete: { backgroundColor: '#1768E8', borderColor: '#1768E8' },
  check: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  stepLine: { position: 'absolute', top: 22, bottom: -1, width: 2, backgroundColor: '#DCE5F0' },
  stepLineComplete: { backgroundColor: '#1768E8' },
  stepCopy: { flex: 1, paddingLeft: 12, paddingBottom: 18 },
  lastStepCopy: { paddingBottom: 14 },
  stepTitle: { color: '#8491A5', fontSize: 14, fontWeight: '700' },
  stepTitleComplete: { color: '#14284B' },
  stepDescription: { color: '#8491A5', fontSize: 12, lineHeight: 17, marginTop: 4 },
  detailsCard: { backgroundColor: '#FFFFFF', borderColor: '#E0E8F2', borderWidth: 1, borderRadius: 18, paddingHorizontal: 16 },
  infoRow: { paddingVertical: 14 },
  divider: { borderBottomWidth: 1, borderBottomColor: '#E9EEF5' },
  infoLabel: { color: '#8491A5', fontSize: 12, marginBottom: 5 },
  infoValue: { color: '#14284B', fontSize: 14, fontWeight: '600' },
  technicianCard: { backgroundColor: '#EAF2FF', borderRadius: 18, padding: 16, marginTop: 20 },
  technicianTitle: { color: '#8491A5', fontSize: 12, fontWeight: '700' },
  technicianName: { color: '#14284B', fontSize: 16, fontWeight: '800', marginTop: 6 },
  technicianNote: { color: '#64748B', fontSize: 12, lineHeight: 18, marginTop: 5 },
  button: { minHeight: 54, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1768E8', borderRadius: 16, marginTop: 22 },
  buttonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
