import { useCallback, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { ActivityIndicator, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from '@/components/native';
import { getAssignedBookings, getTechnicianProfile, saveTechnicianProfile, uploadTechnicianAvatar, type TechnicianProfile } from '@/lib/bookings';
import { isPreviewMode } from '@/lib/demo-mode';
import { TechnicianNav } from '@/components/technician-nav';

function prettyDate(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export default function TechnicianProfileScreen() {
  const router = useRouter();
  const [profile, setProfile] = useState<TechnicianProfile | null>(null);
  const [bio, setBio] = useState('');
  const [services, setServices] = useState('');
  const [area, setArea] = useState('');
  const [years, setYears] = useState('0');
  const [certifications, setCertifications] = useState('');
  const [completedCount, setCompletedCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');
  const [messageError, setMessageError] = useState(false);

  const load = useCallback(async () => {
    if (isPreviewMode()) { setLoading(false); return; }
    setLoading(true);
    setMessage('');
    try {
      const [loadedProfile, jobs] = await Promise.all([getTechnicianProfile(), getAssignedBookings()]);
      setProfile(loadedProfile);
      setBio(loadedProfile.technician_bio);
      setServices(loadedProfile.technician_services.join(', '));
      setArea(loadedProfile.service_area);
      setYears(String(loadedProfile.years_experience));
      setCertifications(loadedProfile.technician_certifications.join(', '));
      setCompletedCount(jobs.filter((job) => job.status === 'Completed').length);
    } catch (error) {
      setMessageError(true);
      setMessage(error instanceof Error ? error.message : 'Could not load your technician profile.');
    } finally { setLoading(false); }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function chooseProfilePhoto() {
    setUploading(true);
    setMessage('');
    try {
      if (Platform.OS !== 'web') {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) throw new Error('Allow photo-library access to choose a profile picture.');
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (result.canceled || !result.assets[0]) return;

      const asset = result.assets[0];
      const contentType = asset.mimeType || 'image/jpeg';
      if (asset.fileSize && asset.fileSize > 5 * 1024 * 1024) {
        throw new Error('Choose an image smaller than 5 MB.');
      }
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(contentType)) {
        throw new Error('Choose a JPG, PNG, or WebP image.');
      }

      const response = await fetch(asset.uri);
      if (!response.ok) throw new Error('Could not read the selected photo. Please choose it again.');
      const file = await response.blob();
      if (file.size > 5 * 1024 * 1024) throw new Error('Choose an image smaller than 5 MB.');
      const extension = contentType.split('/')[1] === 'jpeg' ? 'jpg' : contentType.split('/')[1];
      const url = await uploadTechnicianAvatar(file, `profile.${extension}`, contentType);
      setProfile((current) => current ? { ...current, technician_avatar_url: url } : current);
      setMessageError(false);
      setMessage('Profile photo uploaded. Save your profile to submit it for EBN review.');
    } catch (error) {
      setMessageError(true);
      setMessage(error instanceof Error ? error.message : 'Could not upload your photo.');
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    const experience = Number(years);
    if (!Number.isInteger(experience) || experience < 0 || experience > 60) {
      setMessageError(true);
      setMessage('Enter professional experience from 0 to 60 years.');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      const serviceList = services.split(',').map((value) => value.trim()).filter(Boolean);
      const certificationList = certifications.split(',').map((value) => value.trim()).filter(Boolean);
      await saveTechnicianProfile({
        bio: bio.trim(),
        services: serviceList,
        area: area.trim(), years: experience,
        available: profile?.technician_available ?? false,
        avatarUrl: profile?.technician_avatar_url ?? '',
        certifications: certificationList,
      });
      setProfile((current) => current ? {
        ...current,
        technician_bio: bio.trim(),
        technician_services: serviceList,
        service_area: area.trim(),
        years_experience: experience,
        technician_certifications: certificationList,
        technician_review_status: current.technician_approved ? 'Approved' : 'Pending',
        technician_submitted_at: current.technician_approved ? current.technician_submitted_at : new Date().toISOString(),
        technician_review_note: current.technician_approved ? current.technician_review_note : '',
      } : current);
      setMessageError(false);
      setMessage(profile?.technician_approved ? 'Profile updated. Your EBN approval remains active.' : 'Profile saved and submitted for EBN review.');
    } catch (error) {
      setMessageError(true);
      setMessage(error instanceof Error ? error.message : 'Could not save your profile.');
    } finally { setSaving(false); }
  }

  const approvedSince = prettyDate(profile?.technician_approved_at ?? null);
  const yearsWithEbn = profile?.technician_approved_at
    ? Math.max(0, (Date.now() - new Date(profile.technician_approved_at).getTime()) / (365.25 * 24 * 60 * 60 * 1000))
    : 0;
  const ebnDuration = yearsWithEbn >= 1 ? `${yearsWithEbn.toFixed(1)} years` : approvedSince ? 'Less than 1 year' : 'Begins after approval';
  const status = profile?.technician_review_status ?? 'Pending';

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable style={styles.back} onPress={() => router.canGoBack() ? router.back() : router.replace('/technician-home')}><Text style={styles.backText}>‹  Technician Home</Text></Pressable>
        <Text style={styles.eyebrow}>PROFESSIONAL PROFILE</Text>
        <Text style={styles.title}>Your profile</Text>
        <Text style={styles.subtitle}>Build a clear profile so EBN can review your skills and customers can learn who is assigned to their repair.</Text>

        {isPreviewMode() ? <Text style={styles.preview}>Preview mode · Sign in to create a profile saved to your EBN account.</Text> : null}
        {loading ? <ActivityIndicator color="#1768E8" style={styles.loader} /> : null}
        {message ? <Text accessibilityRole="alert" style={[styles.message, messageError && styles.error]}>{message}</Text> : null}

        {!isPreviewMode() && !loading ? (
          <>
            <View style={styles.profileHero}>
              <View style={styles.avatarWrap}>
                {profile?.technician_avatar_url ? <Image source={{ uri: profile.technician_avatar_url }} style={styles.avatar} contentFit="cover" /> : <Text style={styles.avatarInitial}>{profile?.full_name?.charAt(0).toUpperCase() || 'T'}</Text>}
              </View>
              <Text style={styles.name}>{profile?.full_name || 'Technician'}</Text>
              <View style={[styles.approvalBadge, status === 'Approved' && styles.approvalGood, status === 'Rejected' && styles.approvalRejected]}><Text style={[styles.approvalText, status === 'Approved' && styles.approvalGoodText, status === 'Rejected' && styles.approvalRejectedText]}>{status === 'Approved' ? '✓ EBN approved' : status === 'Rejected' ? 'Profile needs changes' : 'Awaiting EBN approval'}</Text></View>
              <Text style={styles.areaLine}>{area || profile?.service_area || 'Add your service area'}</Text>
              <Pressable style={styles.photoButton} onPress={chooseProfilePhoto} disabled={uploading}>{uploading ? <ActivityIndicator color="#1768E8" /> : <Text style={styles.photoButtonText}>{profile?.technician_avatar_url ? 'Change profile photo' : 'Add profile photo'}</Text>}</Pressable>
            </View>

            {profile?.technician_review_note ? <View style={styles.reviewNote}><Text style={styles.reviewTitle}>EBN review note</Text><Text style={styles.reviewCopy}>{profile.technician_review_note}</Text></View> : null}

            <View style={styles.statsRow}>
              <Stat value={String(completedCount)} label="EBN jobs completed" />
              <Stat value={ebnDuration} label={approvedSince ? `With EBN since ${approvedSince}` : 'EBN experience'} />
              <Stat value={`${Number(years || 0)} yrs`} label="Professional experience" />
            </View>

            <Text style={styles.section}>About you</Text>
            <View style={styles.formCard}>
              <Text style={styles.fieldLabel}>Professional introduction</Text>
              <TextInput style={[styles.input, styles.multiline]} value={bio} onChangeText={setBio} placeholder="Describe your repair experience and the work you specialize in" placeholderTextColor="#8491A5" multiline textAlignVertical="top" maxLength={500} />
              <Text style={styles.fieldLabel}>Professional experience (years)</Text>
              <TextInput style={styles.input} value={years} onChangeText={(value) => setYears(value.replace(/[^0-9]/g, ''))} placeholder="For example, 5" placeholderTextColor="#8491A5" keyboardType="number-pad" />
              <Text style={styles.fieldLabel}>Service area</Text>
              <TextInput style={styles.input} value={area} onChangeText={setArea} placeholder="For example, Bole, Addis Ababa" placeholderTextColor="#8491A5" />
            </View>

            <Text style={styles.section}>My service gigs</Text>
            <Text style={styles.sectionHint}>Add the exact EBN service names you are qualified to handle. EBN reviews your specialties before customers see your profile.</Text>
            <View style={styles.formCard}>
              <Text style={styles.fieldLabel}>Specialties, separated by commas</Text>
              <TextInput style={[styles.input, styles.multilineShort]} value={services} onChangeText={setServices} placeholder="TV Repair, Refrigerator Repair" placeholderTextColor="#8491A5" multiline textAlignVertical="top" />
              {services.split(',').map((item) => item.trim()).filter(Boolean).map((service) => <View key={service} style={styles.gigCard}><View style={styles.gigIcon}><Text style={styles.gigIconText}>✓</Text></View><View style={styles.gigCopy}><Text style={styles.gigTitle}>{service}</Text><Text style={styles.gigDescription}>{Number(years || 0)} years professional experience · service coverage: {area || 'not set'}</Text></View></View>)}
            </View>

            <Text style={styles.section}>Certificates & qualifications</Text>
            <View style={styles.formCard}>
              <Text style={styles.fieldLabel}>Add qualifications, separated by commas</Text>
              <TextInput style={[styles.input, styles.multilineShort]} value={certifications} onChangeText={setCertifications} placeholder="Electronics repair certificate, Samsung service training" placeholderTextColor="#8491A5" multiline textAlignVertical="top" />
              <Text style={styles.privacy}>These details are submitted to EBN for review. EBN approval is shown separately from experience you enter yourself.</Text>
            </View>

            <View style={styles.ebnCard}>
              <Text style={styles.ebnTitle}>Your EBN standing</Text>
              <Text style={styles.ebnText}>{status === 'Approved' ? `EBN approved your technician profile${approvedSince ? ` in ${approvedSince}` : ''}. Your EBN experience above is calculated from that approval date.` : 'Your time with EBN starts on your approval date. The approval badge and EBN job count are based on company records.'}</Text>
            </View>
            <Pressable style={styles.saveButton} onPress={() => void save()} disabled={saving || uploading}>{saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.saveText}>Save profile for EBN review</Text>}</Pressable>
          </>
        ) : null}
      </ScrollView>
      <TechnicianNav active="Profile" />
    </SafeAreaView>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return <View style={styles.stat}><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F5F8FC' }, content: { flexGrow: 1, padding: 20, paddingBottom: 28 },
  back: { alignSelf: 'flex-start', paddingVertical: 8, paddingRight: 10 }, backText: { color: '#1768E8', fontSize: 14, fontWeight: '700' },
  eyebrow: { color: '#1768E8', fontSize: 10, fontWeight: '800', letterSpacing: 1, marginTop: 7 }, title: { color: '#14284B', fontSize: 27, fontWeight: '800', marginTop: 4 }, subtitle: { color: '#8491A5', fontSize: 13, lineHeight: 19, marginTop: 5, marginBottom: 17 },
  preview: { color: '#164A86', backgroundColor: '#E5F1FF', borderRadius: 12, padding: 12, fontSize: 12, lineHeight: 18 }, loader: { marginVertical: 26 }, message: { color: '#17603A', backgroundColor: '#E2F5E9', borderRadius: 12, padding: 12, fontSize: 12, lineHeight: 17, marginBottom: 12 }, error: { color: '#B42318', backgroundColor: '#FEE4E2' },
  profileHero: { alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 20, borderColor: '#E0E8F2', borderWidth: 1, padding: 18 }, avatarWrap: { width: 94, height: 94, borderRadius: 47, backgroundColor: '#DCEBFF', borderWidth: 4, borderColor: '#EDF4FF', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, avatar: { width: 94, height: 94 }, avatarInitial: { color: '#1768E8', fontSize: 36, fontWeight: '800' }, name: { color: '#14284B', fontSize: 20, fontWeight: '800', marginTop: 11 },
  approvalBadge: { borderRadius: 12, backgroundColor: '#FFF5D8', paddingHorizontal: 11, paddingVertical: 6, marginTop: 8 }, approvalText: { color: '#805400', fontSize: 11, fontWeight: '800' }, approvalGood: { backgroundColor: '#E2F5E9' }, approvalGoodText: { color: '#17603A' }, approvalRejected: { backgroundColor: '#FEE4E2' }, approvalRejectedText: { color: '#B42318' }, areaLine: { color: '#8491A5', fontSize: 12, marginTop: 7 }, photoButton: { minHeight: 38, borderColor: '#1768E8', borderWidth: 1, borderRadius: 11, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', marginTop: 12 }, photoButtonText: { color: '#1768E8', fontSize: 11, fontWeight: '800' },
  reviewNote: { backgroundColor: '#FFF5D8', borderRadius: 13, padding: 13, marginTop: 13 }, reviewTitle: { color: '#805400', fontSize: 12, fontWeight: '800' }, reviewCopy: { color: '#805400', fontSize: 12, lineHeight: 17, marginTop: 4 },
  statsRow: { flexDirection: 'row', gap: 8, marginTop: 13 }, stat: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#E0E8F2', padding: 11, minHeight: 71, justifyContent: 'center' }, statValue: { color: '#14284B', fontSize: 14, fontWeight: '800' }, statLabel: { color: '#8491A5', fontSize: 9, lineHeight: 13, marginTop: 4 },
  section: { color: '#14284B', fontSize: 17, fontWeight: '800', marginTop: 22, marginBottom: 9 }, sectionHint: { color: '#8491A5', fontSize: 12, lineHeight: 17, marginTop: -3, marginBottom: 10 }, formCard: { backgroundColor: '#FFFFFF', borderRadius: 17, borderColor: '#E0E8F2', borderWidth: 1, padding: 15, gap: 9 }, fieldLabel: { color: '#35445D', fontSize: 12, fontWeight: '700', marginTop: 3 }, input: { minHeight: 45, backgroundColor: '#F8FAFD', borderWidth: 1, borderColor: '#DDE6F1', borderRadius: 12, paddingHorizontal: 12, color: '#14284B', fontSize: 12 }, multiline: { minHeight: 95, paddingTop: 11 }, multilineShort: { minHeight: 68, paddingTop: 10 },
  gigCard: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#F5F8FC', borderRadius: 13, padding: 11, marginTop: 4 }, gigIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: '#E5F1FF', alignItems: 'center', justifyContent: 'center' }, gigIconText: { color: '#1768E8', fontWeight: '800' }, gigCopy: { flex: 1 }, gigTitle: { color: '#14284B', fontSize: 12, fontWeight: '800' }, gigDescription: { color: '#8491A5', fontSize: 10, lineHeight: 14, marginTop: 3 },
  privacy: { color: '#8491A5', fontSize: 10, lineHeight: 15 }, ebnCard: { backgroundColor: '#081B3B', borderRadius: 16, padding: 15, marginTop: 17 }, ebnTitle: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' }, ebnText: { color: '#D4DEEC', fontSize: 11, lineHeight: 17, marginTop: 6 },
  saveButton: { minHeight: 51, backgroundColor: '#1768E8', borderRadius: 14, justifyContent: 'center', alignItems: 'center', marginTop: 17 }, saveText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
});
