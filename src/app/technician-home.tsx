import { useCallback, useState } from 'react';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from '@/components/native';
import { getAssignedBookings, getTechnicianProfile, saveTechnicianProfile, type BookingRow, type TechnicianProfile } from '@/lib/bookings';
import { isPreviewMode, stopPreviewMode } from '@/lib/demo-mode';
import { supabase } from '@/lib/supabase';
import { TechnicianNav } from '@/components/technician-nav';

function isFinished(status: string) { return status === 'Completed' || status === 'Cancelled'; }

export default function TechnicianHomeScreen() {
  const router = useRouter();
  const [jobs, setJobs] = useState<BookingRow[]>([]);
  const [profile, setProfile] = useState<TechnicianProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingAvailability, setSavingAvailability] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const assigned = await getAssignedBookings();
      setJobs(assigned);
      if (!isPreviewMode()) setProfile(await getTechnicianProfile());
      else setProfile(null);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not load your technician dashboard.');
    } finally { setLoading(false); }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const waitingForApproval = jobs.filter((job) => job.quotation_status === 'awaiting_approval').length;
  const activeJobs = jobs.filter((job) => !isFinished(job.status)).length;
  const completedJobs = jobs.filter((job) => job.status === 'Completed').length;
  const nextJob = jobs.find((job) => !isFinished(job.status));

  async function toggleAvailability() {
    if (!profile?.technician_approved) return;
    setSavingAvailability(true);
    setErrorMessage('');
    try {
      const next = !profile.technician_available;
      await saveTechnicianProfile({
        bio: profile.technician_bio, services: profile.technician_services, area: profile.service_area,
        years: profile.years_experience, available: next, avatarUrl: profile.technician_avatar_url,
        certifications: profile.technician_certifications,
      });
      setProfile({ ...profile, technician_available: next });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not update availability.');
    } finally { setSavingAvailability(false); }
  }

  async function signOut() {
    if (isPreviewMode()) { stopPreviewMode(); router.replace('/'); return; }
    const { error } = await supabase?.auth.signOut() ?? { error: new Error('Database not connected.') };
    if (error) setErrorMessage(error.message);
    else router.replace('/');
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View style={styles.greetingRow}>
            <View style={styles.avatar}>
              {profile?.technician_avatar_url ? <Image source={{ uri: profile.technician_avatar_url }} style={styles.avatarImage} contentFit="cover" /> : <Text style={styles.avatarInitial}>{profile?.full_name?.charAt(0).toUpperCase() || 'T'}</Text>}
            </View>
            <View style={styles.greetingCopy}>
              <Text style={styles.eyebrow}>EBN TECHNICIAN</Text>
              <Text style={styles.greeting}>Hello{profile?.full_name ? `, ${profile.full_name.split(' ')[0]}` : ''}</Text>
            </View>
          </View>
          <Pressable style={styles.signOut} onPress={() => void signOut()}><Text style={styles.signOutText}>{isPreviewMode() ? 'Exit preview' : 'Sign out'}</Text></Pressable>
        </View>

        {isPreviewMode() ? <Text style={styles.preview}>Preview mode · Dashboard figures use sample requests only.</Text> : null}
        {profile && !profile.technician_approved ? (
          <Pressable style={styles.approvalCard} onPress={() => router.push('/technician-profile' as Href)}>
            <Text style={styles.approvalTitle}>{profile.technician_review_status === 'Rejected' ? 'Profile needs updates' : 'Your profile is awaiting EBN approval'}</Text>
            <Text style={styles.approvalText}>{profile.technician_review_note || 'Complete your professional profile and EBN will review it before you receive assignments.'}</Text>
          </Pressable>
        ) : null}

        <View style={styles.availabilityCard}>
          <View style={styles.availabilityCopy}>
            <Text style={styles.availabilityTitle}>Availability</Text>
            <Text style={styles.availabilityDescription}>{profile?.technician_approved ? 'Let EBN know whether you can receive new assignments.' : 'Availability turns on after EBN approves your profile.'}</Text>
          </View>
          <Pressable accessibilityRole="switch" accessibilityState={{ checked: Boolean(profile?.technician_available), disabled: !profile?.technician_approved }} style={[styles.switchTrack, profile?.technician_available && styles.switchOn]} onPress={() => void toggleAvailability()} disabled={!profile?.technician_approved || savingAvailability}>
            {savingAvailability ? <ActivityIndicator color="#FFFFFF" /> : <View style={[styles.switchThumb, profile?.technician_available && styles.switchThumbOn]} />}
          </Pressable>
        </View>

        <Text style={styles.sectionTitle}>Today at a glance</Text>
        <View style={styles.statsRow}>
          <StatCard value={String(activeJobs)} label="Active jobs" />
          <StatCard value={String(waitingForApproval)} label="Awaiting customer" />
          <StatCard value={String(completedJobs)} label="Completed" />
        </View>

        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Next assignment</Text>
          <Pressable onPress={() => router.push('/technician' as Href)}><Text style={styles.link}>All requests</Text></Pressable>
        </View>
        {loading ? <ActivityIndicator color="#1768E8" style={styles.loader} /> : null}
        {errorMessage ? <Text accessibilityRole="alert" style={styles.error}>{errorMessage}</Text> : null}
        {!loading && !errorMessage && !nextJob ? (
          <View style={styles.emptyCard}><Text style={styles.emptyTitle}>No active assignment</Text><Text style={styles.emptyText}>New requests assigned by EBN will appear here.</Text></View>
        ) : null}
        {nextJob ? (
          <View style={styles.jobCard}>
            <View style={styles.jobTop}><Text style={styles.jobEyebrow}>UP NEXT</Text><Text style={styles.statusPill}>{nextJob.status}</Text></View>
            <Text style={styles.jobTitle}>{nextJob.service}</Text>
            <Text style={styles.jobMeta}>{nextJob.brand}{nextJob.model ? ` · ${nextJob.model}` : ''}</Text>
            <Text style={styles.jobMeta}>{nextJob.appointment_date} · {nextJob.appointment_time}</Text>
            <Text style={styles.jobMeta}>{nextJob.address}</Text>
            {nextJob.quotation_status === 'awaiting_approval' ? <Text style={styles.waiting}>Estimate sent · waiting for customer approval</Text> : null}
            <Pressable style={styles.primaryButton} onPress={() => router.push('/technician' as Href)}><Text style={styles.primaryText}>Open Assigned Requests</Text></Pressable>
          </View>
        ) : null}

        <Text style={styles.sectionTitle}>Professional profile</Text>
        <Pressable style={styles.profilePreview} onPress={() => router.push('/technician-profile' as Href)}>
          <View style={styles.profileInfo}><Text style={styles.profileTitle}>Your public technician profile</Text><Text style={styles.profileText}>{profile?.technician_services?.length ? profile.technician_services.join(' · ') : 'Add specialties and experience for EBN review.'}</Text></View><Text style={styles.chevron}>›</Text>
        </Pressable>
      </ScrollView>
      <TechnicianNav active="Home" />
    </SafeAreaView>
  );
}

function StatCard({ value, label }: { value: string; label: string }) {
  return <View style={styles.statCard}><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F5F8FC' }, content: { flexGrow: 1, padding: 20, paddingBottom: 24 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 7, marginBottom: 15 },
  greetingRow: { flexDirection: 'row', alignItems: 'center', gap: 11 }, avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#DCEBFF', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { width: 48, height: 48 }, avatarInitial: { color: '#1768E8', fontSize: 20, fontWeight: '800' }, greetingCopy: { gap: 3 }, eyebrow: { color: '#1768E8', fontSize: 10, fontWeight: '800', letterSpacing: 1 }, greeting: { color: '#14284B', fontSize: 19, fontWeight: '800' },
  signOut: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, borderColor: '#DCE5F0', borderWidth: 1, backgroundColor: '#FFFFFF' }, signOutText: { color: '#1768E8', fontSize: 11, fontWeight: '700' },
  preview: { color: '#164A86', backgroundColor: '#E5F1FF', borderRadius: 12, padding: 11, fontSize: 11, lineHeight: 16, marginBottom: 12 },
  approvalCard: { backgroundColor: '#FFF5D8', borderRadius: 15, padding: 14, marginBottom: 14 }, approvalTitle: { color: '#805400', fontSize: 14, fontWeight: '800' }, approvalText: { color: '#805400', fontSize: 12, lineHeight: 18, marginTop: 5 },
  availabilityCard: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderRadius: 17, borderWidth: 1, borderColor: '#E0E8F2', padding: 15 }, availabilityCopy: { flex: 1 }, availabilityTitle: { color: '#14284B', fontSize: 15, fontWeight: '800' }, availabilityDescription: { color: '#8491A5', fontSize: 11, lineHeight: 16, marginTop: 4 },
  switchTrack: { width: 48, height: 28, borderRadius: 16, backgroundColor: '#CBD5E1', padding: 3, justifyContent: 'center' }, switchOn: { backgroundColor: '#1768E8' }, switchThumb: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF' }, switchThumbOn: { alignSelf: 'flex-end' },
  sectionTitle: { color: '#14284B', fontSize: 17, fontWeight: '800', marginTop: 22, marginBottom: 11 }, statsRow: { flexDirection: 'row', gap: 9 }, statCard: { flex: 1, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E0E8F2', borderRadius: 15, paddingVertical: 14, paddingHorizontal: 10 }, statValue: { color: '#14284B', fontSize: 21, fontWeight: '800' }, statLabel: { color: '#8491A5', fontSize: 10, lineHeight: 14, marginTop: 4 },
  sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, link: { color: '#1768E8', fontSize: 12, fontWeight: '700', marginTop: 14 }, loader: { marginVertical: 22 }, error: { color: '#B42318', backgroundColor: '#FEE4E2', borderRadius: 12, padding: 12, fontSize: 12, marginTop: 12 },
  emptyCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E0E8F2', borderRadius: 17, padding: 17 }, emptyTitle: { color: '#14284B', fontSize: 15, fontWeight: '800' }, emptyText: { color: '#8491A5', fontSize: 12, lineHeight: 18, marginTop: 5 },
  jobCard: { backgroundColor: '#081B3B', borderRadius: 20, padding: 17 }, jobTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, jobEyebrow: { color: '#8DC5FF', fontSize: 10, fontWeight: '800', letterSpacing: 1 }, statusPill: { color: '#8DC5FF', backgroundColor: '#173966', borderRadius: 10, overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 5, fontSize: 10, fontWeight: '700' }, jobTitle: { color: '#FFFFFF', fontSize: 19, fontWeight: '800', marginTop: 11 }, jobMeta: { color: '#D4DEEC', fontSize: 12, lineHeight: 18, marginTop: 5 }, waiting: { color: '#805400', backgroundColor: '#FFF5D8', borderRadius: 10, padding: 10, fontSize: 11, fontWeight: '700', marginTop: 12 }, primaryButton: { minHeight: 43, backgroundColor: '#1768E8', borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 15 }, primaryText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  profilePreview: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E0E8F2', borderRadius: 15, padding: 14 }, profileInfo: { flex: 1 }, profileTitle: { color: '#14284B', fontSize: 13, fontWeight: '800' }, profileText: { color: '#8491A5', fontSize: 11, lineHeight: 16, marginTop: 4 }, chevron: { color: '#8491A5', fontSize: 24, paddingHorizontal: 3 },
});
