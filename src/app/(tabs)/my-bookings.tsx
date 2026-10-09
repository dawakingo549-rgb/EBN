import { useCallback, useState } from 'react';
import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from '@/components/native';
import { DeviceIcon } from '@/components/DeviceIcon';
import { getMyBookings, type BookingRow } from '@/lib/bookings';
import { isSupabaseConfigured } from '@/lib/supabase';
import { getPreviewBookings, isPreviewMode } from '@/lib/demo-mode';

type Booking = {
  id: string;
  service: string;
  symbol: string;
  icon: string;
  date: string;
  time: string;
  address: string;
  status: string;
  diagnosis?: string;
  estimated_amount?: number | null;
  quotation_status?: string;
  brand?: string;
  model?: string;
  problem?: string;
};

const sampleBookings: Booking[] = [
  { id: 'sample-1', service: 'TV Repair', symbol: 'tv', icon: '📺', date: 'Apr 28, 2025', time: '10 AM–12 PM', address: 'Bole, Addis Ababa', status: 'In Progress' },
  { id: 'sample-2', service: 'Refrigerator Repair', symbol: 'refrigerator', icon: '❄️', date: 'Apr 22, 2025', time: '2 PM–4 PM', address: 'Bole, Addis Ababa', status: 'Technician Assigned' },
  { id: 'sample-3', service: 'Washing Machine Repair', symbol: 'washer', icon: '🫧', date: 'Apr 12, 2025', time: '9 AM–11 AM', address: 'Bole, Addis Ababa', status: 'Completed' },
];

function deviceForService(service: string) {
  const value = service.toLowerCase();
  if (value.includes('refrigerator')) return { symbol: 'refrigerator', icon: '❄️' };
  if (value.includes('washing') || value.includes('washer')) return { symbol: 'washer', icon: '🫧' };
  if (value.includes('microwave')) return { symbol: 'microwave', icon: '🍽️' };
  if (value.includes('sound')) return { symbol: 'speaker', icon: '🔊' };
  if (value.includes('other') || value.includes('laptop')) return { symbol: 'laptop', icon: '💻' };
  return { symbol: 'tv', icon: '📺' };
}

function fromDatabase(row: BookingRow): Booking {
  const device = deviceForService(row.service);
  return {
    id: row.id,
    service: row.service,
    symbol: device.symbol,
    icon: device.icon,
    date: row.appointment_date,
    time: row.appointment_time,
    address: row.address,
    status: row.status,
    diagnosis: row.diagnosis ?? '',
    estimated_amount: row.estimated_amount,
    quotation_status: row.quotation_status,
    brand: row.brand,
    model: row.model ?? '',
    problem: row.problem,
  };
}

function firstParam(value: string | string[] | undefined, fallback: string) {
  if (Array.isArray(value)) return value[0] || fallback;
  return value || fallback;
}

export default function MyRequestsScreen() {
  const router = useRouter();
  const [savedBookings, setSavedBookings] = useState<Booking[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const params = useLocalSearchParams<{
    service?: string | string[]; date?: string | string[]; time?: string | string[]; address?: string | string[];
    brand?: string | string[]; model?: string | string[]; problem?: string | string[];
  }>();

  useFocusEffect(useCallback(() => {
    if (isPreviewMode()) {
      setSavedBookings(getPreviewBookings().map(fromDatabase));
      setLoading(false);
      setLoadError('');
      return;
    }
    if (!isSupabaseConfigured) return;
    let active = true;
    setLoading(true);
    setLoadError('');
    void getMyBookings()
      .then((rows) => { if (active) setSavedBookings(rows.map(fromDatabase)); })
      .catch((error: unknown) => { if (active) setLoadError(error instanceof Error ? error.message : 'Could not load service requests.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []));

  const confirmedBooking: Booking | null = params.service
    ? {
        id: 'just-confirmed',
        service: firstParam(params.service, 'Electronics Repair'),
        symbol: 'tv',
        icon: '🛠️',
        date: firstParam(params.date, 'Date not provided'),
        time: firstParam(params.time, 'Time not provided'),
        address: firstParam(params.address, 'Address not provided'),
        brand: firstParam(params.brand, ''),
        model: firstParam(params.model, ''),
        problem: firstParam(params.problem, ''),
        status: 'Confirmed',
      }
    : null;
  const demoBookings = confirmedBooking ? [confirmedBooking, ...sampleBookings] : sampleBookings;
  const bookings = isPreviewMode()
    ? (savedBookings ?? getPreviewBookings().map(fromDatabase))
    : isSupabaseConfigured
    ? (savedBookings ?? (confirmedBooking ? [confirmedBooking] : []))
    : demoBookings;

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>My Requests</Text>
        <Text style={styles.subtitle}>Track your electronics repair requests.</Text>
        <View style={styles.filters}>
          <Text style={styles.activeFilter}>All</Text>
          <Text style={styles.filter}>Pending</Text>
          <Text style={styles.filter}>In Progress</Text>
          <Text style={styles.filter}>Completed</Text>
        </View>

        {loading ? <ActivityIndicator color="#1768E8" style={styles.loading} /> : null}
        {loadError ? <Text style={styles.error}>{loadError}</Text> : null}
        {isPreviewMode() ? <Text style={styles.previewNotice}>Preview mode · Sample requests are stored only until you reload the app.</Text> : null}

        {isSupabaseConfigured && !isPreviewMode() && !loading && !loadError && bookings.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No requests yet</Text>
            <Text style={styles.emptyText}>Your confirmed service requests will appear here.</Text>
          </View>
        ) : null}

        {bookings.map((booking) => (
          <Pressable
            key={booking.id}
            style={styles.card}
            onPress={() => router.push({ pathname: '/repair-tracking', params: booking } as unknown as Href)}
          >
            <View style={styles.cardTop}>
              <View style={styles.iconBox}><DeviceIcon name={booking.symbol} fallback={booking.icon} size={34} /></View>
              <View style={styles.cardInfo}>
                <Text style={styles.service}>{booking.service}</Text>
                <Text style={styles.meta}>{booking.date} · {booking.time}</Text>
                <Text style={styles.status}>{booking.status}</Text>
              </View>
              <Text style={styles.arrow}>›</Text>
            </View>
            <View style={styles.progressTrack}><View style={styles.progressFill} /></View>
            <View style={styles.progressLabels}><Text style={styles.progressLabel}>Received</Text><Text style={styles.progressLabel}>Assigned</Text><Text style={styles.progressLabel}>Repairing</Text><Text style={styles.progressLabel}>Completed</Text></View>
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F5F8FC' },
  content: { flexGrow: 1, padding: 18, paddingBottom: 24 },
  title: { color: '#14284B', fontSize: 25, fontWeight: '800', marginTop: 8 },
  subtitle: { color: '#8491A5', fontSize: 14, marginTop: 6, marginBottom: 18 },
  loading: { marginVertical: 24 },
  previewNotice: { color: '#164A86', backgroundColor: '#E5F1FF', borderRadius: 12, padding: 12, fontSize: 12, lineHeight: 17, marginBottom: 14 },
  error: { color: '#B42318', backgroundColor: '#FEE4E2', borderRadius: 12, padding: 14, marginBottom: 14 },
  emptyCard: { backgroundColor: '#FFFFFF', borderColor: '#E0E8F2', borderWidth: 1, borderRadius: 18, padding: 18, marginTop: 4 },
  emptyTitle: { color: '#14284B', fontSize: 16, fontWeight: '800' },
  emptyText: { color: '#8491A5', fontSize: 13, marginTop: 6, lineHeight: 18 },
  filters: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  activeFilter: { color: '#FFFFFF', backgroundColor: '#081B3B', paddingHorizontal: 15, paddingVertical: 9, borderRadius: 20, fontSize: 12, fontWeight: '700', overflow: 'hidden' },
  filter: { color: '#8491A5', fontSize: 11 },
  card: { backgroundColor: '#FFFFFF', borderColor: '#E0E8F2', borderWidth: 1, borderRadius: 20, padding: 14, marginBottom: 13 },
  cardTop: { flexDirection: 'row', alignItems: 'center' },
  iconBox: { width: 58, height: 58, borderRadius: 16, backgroundColor: '#EDF3FF', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  cardInfo: { flex: 1 },
  service: { color: '#14284B', fontSize: 15, fontWeight: '800' },
  meta: { color: '#8491A5', fontSize: 11, marginTop: 5 },
  status: { color: '#1768E8', fontSize: 11, fontWeight: '700', marginTop: 5 },
  arrow: { color: '#8491A5', fontSize: 28 },
  progressTrack: { height: 4, backgroundColor: '#E2EAF4', borderRadius: 2, marginTop: 17 },
  progressFill: { height: 4, width: '42%', backgroundColor: '#1768E8', borderRadius: 2 },
  progressLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 7 },
  progressLabel: { color: '#8491A5', fontSize: 9 },
});
