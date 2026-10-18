import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from '@/components/native';
import { useAppSettings } from '@/lib/app-settings';
import { createBooking } from '@/lib/bookings';
import { notify } from '@/lib/notify';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';

function firstParam(value: string | string[] | undefined, fallback: string) {
  if (Array.isArray(value)) return value[0] || fallback;
  return value || fallback;
}

export default function BookingReviewScreen() {
  const { settings } = useAppSettings();
  const router = useRouter();
  const params = useLocalSearchParams<{
    service?: string | string[];
    date?: string | string[];
    time?: string | string[];
    address?: string | string[];
    brand?: string | string[];
    model?: string | string[];
    problem?: string | string[];
    preferredTechnicianId?: string | string[];
    preferredTechnicianName?: string | string[];
  }>();

  const service = firstParam(params.service, 'Electronics Repair');
  const date = firstParam(params.date, 'No date selected');
  const time = firstParam(params.time, 'No time selected');
  const address = firstParam(params.address, 'No address entered');
  const brand = firstParam(params.brand, '');
  const model = firstParam(params.model, '');
  const problem = firstParam(params.problem, '');
  const preferredTechnicianId = firstParam(params.preferredTechnicianId, '');
  const preferredTechnicianName = firstParam(params.preferredTechnicianName, '');
  const [bookingConfirmed, setBookingConfirmed] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  async function confirmBooking() {
    setIsSaving(true);
    try {
      await createBooking({ service, date, time, address, brand, model, problem, paymentMethod: settings.paymentMethod, preferredTechnicianId: preferredTechnicianId || null });
      setBookingConfirmed(true);
    } catch (error) {
      notify('Request was not saved', error instanceof Error ? error.message : 'Check your connection and try again.');
    } finally {
      setIsSaving(false);
    }
  }

  if (bookingConfirmed) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.successContainer}>
          <Text style={styles.successIcon}>✓</Text>
          <Text style={styles.successTitle}>Booking confirmed!</Text>
          <Text style={styles.successMessage}>
            Your {service} appointment is confirmed for {date}, {time}.
          </Text>
          <Pressable
            style={styles.button}
            onPress={() =>
              router.replace({
                pathname: '/my-bookings',
                params: { service, date, time, address, brand, model, problem },
              } as unknown as Href)
            }
          >
            <Text style={styles.buttonText}>View My Requests</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable
          style={styles.backButton}
          onPress={() => router.canGoBack() ? router.back() : router.replace('/schedule' as Href)}
        >
          <Text style={styles.backText}>‹  Back</Text>
        </Pressable>

        <Text style={styles.title}>Confirm Booking</Text>
        <Text style={styles.subtitle}>Review your appointment details before confirming.</Text>

        <View style={styles.card}>
          <Text style={styles.cardHeading}>Appointment details</Text>
          <InfoRow label="Service" value={service} />
          <InfoRow label="Brand" value={brand || 'Not provided'} />
          {model ? <InfoRow label="Model" value={model} /> : null}
          <InfoRow label="Problem" value={problem || 'Not provided'} />
          <InfoRow label="Date" value={date} />
          <InfoRow label="Time" value={time} />
          <InfoRow label="Service location" value={address} last />
          <InfoRow label="Technician preference" value={preferredTechnicianName || 'No preference — admin will assign based on availability'} last />
          <InfoRow label="Payment Method" value={settings.paymentMethod} />
        </View>

        <Pressable style={styles.button} onPress={() => void confirmBooking()} disabled={isSaving}>
          {isSaving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>Confirm Booking</Text>}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function InfoRow({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.row, !last && styles.divider]}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F5F8FC' },
  content: { flexGrow: 1, padding: 22, paddingBottom: 36 },
  backButton: { alignSelf: 'flex-start', paddingVertical: 10, paddingRight: 16, marginBottom: 20 },
  backText: { color: '#1768E8', fontSize: 17, fontWeight: '600' },
  title: { color: '#14284B', fontSize: 30, fontWeight: '800' },
  subtitle: { color: '#8491A5', fontSize: 16, lineHeight: 23, marginTop: 8, marginBottom: 24 },
  card: { backgroundColor: '#FFFFFF', borderColor: '#E0E8F2', borderWidth: 1, borderRadius: 20, padding: 20 },
  cardHeading: { color: '#14284B', fontSize: 19, fontWeight: '700', marginBottom: 8 },
  row: { minHeight: 48, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 14 },
  divider: { borderBottomWidth: 1, borderBottomColor: '#E9EEF5' },
  label: { color: '#8491A5', fontSize: 14, flex: 1 },
  value: { color: '#14284B', fontSize: 14, fontWeight: '600', textAlign: 'right', flex: 1.4 },
  button: { minHeight: 56, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1768E8', borderRadius: 16, marginTop: 26, paddingHorizontal: 20 },
  buttonText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  successContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  successIcon: { width: 76, height: 76, borderRadius: 38, backgroundColor: '#DDF5E7', color: '#168544', fontSize: 48, fontWeight: '700', textAlign: 'center', lineHeight: 76, overflow: 'hidden' },
  successTitle: { color: '#14284B', fontSize: 28, fontWeight: '800', textAlign: 'center', marginTop: 22 },
  successMessage: { color: '#64748B', fontSize: 16, lineHeight: 24, textAlign: 'center', marginTop: 12 },
});
