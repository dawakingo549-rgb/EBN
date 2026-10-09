import { useCallback, useState } from 'react';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from '@/components/native';
import { DeviceIcon } from '@/components/DeviceIcon';
import { useAppSettings } from '@/lib/app-settings';
import { getMyBookings, type BookingRow } from '@/lib/bookings';
import { isPreviewMode } from '@/lib/demo-mode';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

const services = [
  { name: 'TV Repair', icon: '📺', symbol: 'tv', detail: 'LCD, LED, Smart TV' },
  { name: 'Refrigerator', icon: '❄️', symbol: 'refrigerator', detail: 'All brands and models' },
  { name: 'Washing Machine', icon: '🫧', symbol: 'washer', detail: 'Front load and top load' },
  { name: 'Microwave', icon: '♨️', symbol: 'microwave', detail: 'All types of microwaves' },
  { name: 'Sound System', icon: '🔊', symbol: 'speaker', detail: 'Home and professional audio' },
  { name: 'Other Electronics', icon: '💻', symbol: 'laptop', detail: 'Computers and other devices' },
];

export default function HomeScreen() {
  const router = useRouter();
  const { settings, t } = useAppSettings();
  const [searchText, setSearchText] = useState('');
  const [activeBooking, setActiveBooking] = useState<BookingRow | null>(null);
  const [activeBookingLoading, setActiveBookingLoading] = useState(true);
  const [activeBookingError, setActiveBookingError] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const search = searchText.trim().toLowerCase();
  const filteredServices = services.filter((service) =>
    `${service.name} ${service.detail} ${t(service.name)} ${t(service.detail)}`.toLowerCase().includes(search),
  );

  useFocusEffect(useCallback(() => {
    let isCurrentScreen = true;

    async function loadActiveBooking() {
      setActiveBookingLoading(true);
      setActiveBookingError('');

      async function loadAdminAccess() {
        if (isPreviewMode() || !isSupabaseConfigured || !supabase) {
          if (isCurrentScreen) setIsAdmin(false);
          return;
        }
        try {
          const { data: { user } } = await supabase.auth.getUser();
          if (!user) {
            if (isCurrentScreen) setIsAdmin(false);
            return;
          }
          const { data: profile } = await supabase
            .from('profiles')
            .select('role')
            .eq('id', user.id)
            .maybeSingle();
          if (isCurrentScreen) setIsAdmin(profile?.role === 'Admin');
        } catch {
          if (isCurrentScreen) setIsAdmin(false);
        }
      }

      void loadAdminAccess();

      if (!isPreviewMode() && !isSupabaseConfigured) {
        setActiveBooking(null);
        setActiveBookingLoading(false);
        return;
      }

      try {
        const bookings = await getMyBookings();
        const current = bookings.find((booking) => !isFinishedBooking(booking.status)) ?? null;
        if (isCurrentScreen) setActiveBooking(current);
      } catch (error) {
        if (isCurrentScreen) {
          setActiveBooking(null);
          setActiveBookingError(error instanceof Error ? error.message : t('Could not load your repair request.'));
        }
      } finally {
        if (isCurrentScreen) setActiveBookingLoading(false);
      }
    }

    void loadActiveBooking();
    return () => { isCurrentScreen = false; };
  }, [t]));

  function openService(service: (typeof services)[number]) {
    router.push({
      pathname: '/service-details',
      params: {
        service: service.name,
        icon: service.icon,
        symbol: service.symbol,
        detail: service.detail,
      },
    } as unknown as Href);
  }

  function openActiveBooking(booking: BookingRow) {
    const device = deviceForService(booking.service);
    router.push({
      pathname: '/repair-tracking',
      params: {
        id: booking.id,
        service: booking.service,
        symbol: device.symbol,
        icon: device.icon,
        date: booking.appointment_date,
        time: booking.appointment_time,
        address: booking.address,
        status: booking.status,
        brand: booking.brand,
        model: booking.model ?? '',
        problem: booking.problem,
        diagnosis: booking.diagnosis ?? '',
        estimated_amount: booking.estimated_amount?.toString() ?? '',
        quotation_status: booking.quotation_status,
      },
    } as unknown as Href);
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.greetingRow}>
          <View>
            <Text style={styles.greeting}>{t('Hello')}, {settings.fullName || t('there')} 👋</Text>
            <Text style={styles.subtitle}>Good to see you again</Text>
          </View>
          <Pressable style={styles.profileCircle} onPress={() => router.push('/profile' as Href)} accessibilityLabel="Open profile">
            <Text style={styles.profileIcon}>👤</Text>
          </Pressable>
        </View>

        {isAdmin ? (
          <Pressable
            style={styles.adminShortcut}
            onPress={() => router.push('/admin-dispatch' as Href)}
            accessibilityRole="button"
            accessibilityLabel="Open Admin Dashboard"
          >
            <View style={styles.adminShortcutIcon}><Text style={styles.adminShortcutIconText}>⚙</Text></View>
            <View style={styles.adminShortcutCopy}>
              <Text style={styles.adminShortcutTitle}>Admin Dashboard</Text>
              <Text style={styles.adminShortcutSubtitle}>Review technicians and manage service requests</Text>
            </View>
            <Text style={styles.adminShortcutArrow}>›</Text>
          </Pressable>
        ) : null}

        <View style={styles.searchWrap}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput
            value={searchText}
            onChangeText={setSearchText}
            placeholder="Search for services, devices..."
            placeholderTextColor="#8491A5"
            style={styles.search}
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Search for services and devices"
          />
        </View>

        <View style={styles.banner}>
          <View style={styles.bannerTextArea}>
            <Text style={styles.bannerTitle}>Fast &amp; Reliable{ '\n' }Electronics Repair</Text>
            <Text style={styles.bannerDescription}>Professional technicians · Genuine parts ·{ '\n' }24/7 support</Text>
            <Pressable
              style={styles.bannerButton}
              onPress={() => router.push({ pathname: '/request-service', params: { service: 'Electronics Repair' } } as unknown as Href)}
            >
              <Text style={styles.bannerButtonText}>Request Service  →</Text>
            </Pressable>
          </View>
          <View style={styles.bannerDevice}>
            <DeviceIcon name="tv" fallback="📺" size={64} color="#55C9FF" />
          </View>
        </View>

        <View style={styles.activeSection}>
          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>{t('Your active repair')}</Text>
            <Pressable onPress={() => router.push('/my-bookings' as Href)} accessibilityRole="button">
              <Text style={styles.seeAll}>{t('My Requests')}</Text>
            </Pressable>
          </View>

          {activeBookingLoading ? (
            <View style={styles.activeLoading}><ActivityIndicator color="#1768E8" /><Text style={styles.activeEmptyText}>{t('Checking your requests...')}</Text></View>
          ) : activeBooking ? (
            <Pressable
              style={styles.activeCard}
              onPress={() => openActiveBooking(activeBooking)}
              accessibilityRole="button"
              accessibilityLabel={`${activeBooking.service}, ${activeBooking.status}. ${t('View repair details')}`}
            >
              <View style={styles.activeCardTop}>
                <View style={styles.activeIconBox}>
                  <DeviceIcon name={deviceForService(activeBooking.service).symbol} fallback={deviceForService(activeBooking.service).icon} size={32} />
                </View>
                <View style={styles.activeInfo}>
                  <Text style={styles.activeService}>{t(activeBooking.service)}</Text>
                  <Text style={styles.activeMeta}>{activeBooking.appointment_date} · {activeBooking.appointment_time}</Text>
                </View>
                <Text style={styles.activeArrow}>›</Text>
              </View>
              <View style={styles.activeStatusRow}>
                <Text style={styles.activeStatusLabel}>{t('Current status')}</Text>
                <Text style={styles.activeStatus}>{t(activeBooking.status)}</Text>
              </View>
              <View style={styles.activeProgressTrack}>
                <View style={[styles.activeProgressFill, { width: `${progressForStatus(activeBooking.status) * 100}%` }]} />
              </View>
              <Text style={styles.activeLink}>{t('View repair details')}  →</Text>
            </Pressable>
          ) : (
            <View style={styles.activeEmptyCard}>
              <Text style={styles.activeEmptyTitle}>{activeBookingError ? t('Requests are unavailable right now') : t('No active repairs yet')}</Text>
              <Text style={styles.activeEmptyText}>
                {activeBookingError || t('Your current repair will appear here after you request a service.')}
              </Text>
              <Pressable style={styles.emptyAction} onPress={() => router.push('/services' as Href)} accessibilityRole="button">
                <Text style={styles.emptyActionText}>{t('Browse services')}</Text>
              </Pressable>
            </View>
          )}
        </View>

        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Our Services</Text>
          <Pressable onPress={() => router.push('/services' as Href)}>
            <Text style={styles.seeAll}>See All</Text>
          </Pressable>
        </View>

        <View style={styles.grid}>
          {filteredServices.map((service) => (
            <Pressable key={service.name} style={styles.serviceCard} onPress={() => openService(service)}>
              <View style={styles.serviceIconBox}>
                <DeviceIcon name={service.symbol} fallback={service.icon} size={30} />
              </View>
              <Text style={styles.serviceName}>{service.name}</Text>
            </Pressable>
          ))}
        </View>

        {filteredServices.length === 0 && (
          <Text style={styles.noResults}>{t('No services match')} “{searchText}”.</Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function isFinishedBooking(status: string) {
  const normalized = status.trim().toLowerCase();
  return normalized === 'completed' || normalized === 'cancelled' || normalized === 'canceled';
}

function progressForStatus(status: string) {
  const normalized = status.toLowerCase();
  if (normalized.includes('completed')) return 1;
  if (normalized.includes('repair') || normalized.includes('progress')) return 0.76;
  if (normalized.includes('diagnos') || normalized.includes('approval') || normalized.includes('estimate')) return 0.54;
  if (normalized.includes('assign')) return 0.32;
  return 0.12;
}

function deviceForService(service: string) {
  const value = service.toLowerCase();
  if (value.includes('refrigerator')) return { symbol: 'refrigerator', icon: '❄️' };
  if (value.includes('washing') || value.includes('washer')) return { symbol: 'washer', icon: '🫧' };
  if (value.includes('microwave')) return { symbol: 'microwave', icon: '🍽️' };
  if (value.includes('sound')) return { symbol: 'speaker', icon: '🔊' };
  if (value.includes('other') || value.includes('laptop')) return { symbol: 'laptop', icon: '💻' };
  return { symbol: 'tv', icon: '📺' };
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F5F8FC' },
  content: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 24 },
  greetingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 },
  greeting: { color: '#14284B', fontSize: 25, fontWeight: '800' },
  subtitle: { color: '#8491A5', fontSize: 16, marginTop: 4 },
  adminShortcut: { minHeight: 76, flexDirection: 'row', alignItems: 'center', backgroundColor: '#081B3B', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12, marginTop: -8, marginBottom: 20 },
  adminShortcutIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#173B70', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  adminShortcutIconText: { color: '#FFFFFF', fontSize: 22, fontWeight: '700' },
  adminShortcutCopy: { flex: 1 },
  adminShortcutTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  adminShortcutSubtitle: { color: '#C5D4EA', fontSize: 11, lineHeight: 15, marginTop: 3 },
  adminShortcutArrow: { color: '#FFFFFF', fontSize: 25, marginLeft: 8 },
  profileCircle: { width: 54, height: 54, borderRadius: 27, backgroundColor: '#E7EEF8', alignItems: 'center', justifyContent: 'center' },
  profileIcon: { fontSize: 25 },
  searchWrap: { height: 52, flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderColor: '#E0E8F2', borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, marginBottom: 22 },
  searchIcon: { color: '#8491A5', fontSize: 22, marginRight: 8 },
  search: { flex: 1, height: '100%', color: '#14284B', fontSize: 15 },
  banner: { minHeight: 166, backgroundColor: '#081B3B', borderRadius: 24, padding: 20, marginBottom: 25, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bannerTextArea: { flex: 1 },
  bannerTitle: { color: '#FFFFFF', fontSize: 21, fontWeight: '800', lineHeight: 27 },
  bannerDescription: { color: '#D3DCEC', fontSize: 12, lineHeight: 18, marginTop: 8 },
  bannerButton: { alignSelf: 'flex-start', backgroundColor: '#FFFFFF', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 24, marginTop: 12 },
  bannerButtonText: { color: '#1768E8', fontWeight: '800', fontSize: 12 },
  bannerDevice: { width: 72, height: 72, alignItems: 'center', justifyContent: 'center', marginLeft: 8, borderRadius: 20, backgroundColor: '#0F2B53' },
  activeSection: { marginBottom: 24 },
  activeCard: { backgroundColor: '#FFFFFF', borderColor: '#DCE7F5', borderWidth: 1, borderRadius: 20, padding: 15 },
  activeCardTop: { flexDirection: 'row', alignItems: 'center' },
  activeIconBox: { width: 56, height: 56, borderRadius: 17, backgroundColor: '#EDF3FF', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  activeInfo: { flex: 1 },
  activeService: { color: '#14284B', fontSize: 16, fontWeight: '800' },
  activeMeta: { color: '#8491A5', fontSize: 11, marginTop: 5 },
  activeArrow: { color: '#8491A5', fontSize: 28, paddingLeft: 6 },
  activeStatusRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 },
  activeStatusLabel: { color: '#8491A5', fontSize: 12 },
  activeStatus: { color: '#1768E8', backgroundColor: '#EDF4FF', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, fontSize: 11, fontWeight: '700', overflow: 'hidden' },
  activeProgressTrack: { height: 5, backgroundColor: '#E4EBF5', borderRadius: 3, overflow: 'hidden', marginTop: 14 },
  activeProgressFill: { height: '100%', backgroundColor: '#1768E8', borderRadius: 3 },
  activeLink: { alignSelf: 'flex-end', color: '#1768E8', fontSize: 12, fontWeight: '700', marginTop: 12 },
  activeEmptyCard: { backgroundColor: '#FFFFFF', borderColor: '#DCE7F5', borderWidth: 1, borderRadius: 20, padding: 16 },
  activeEmptyTitle: { color: '#14284B', fontSize: 15, fontWeight: '800' },
  activeEmptyText: { color: '#8491A5', fontSize: 12, lineHeight: 18, marginTop: 6 },
  activeLoading: { minHeight: 72, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: '#FFFFFF', borderColor: '#DCE7F5', borderWidth: 1, borderRadius: 18, padding: 14 },
  emptyAction: { alignSelf: 'flex-start', backgroundColor: '#1768E8', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, marginTop: 14 },
  emptyActionText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  sectionTitle: { color: '#14284B', fontSize: 20, fontWeight: '800' },
  seeAll: { color: '#1768E8', fontSize: 14, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  serviceCard: { width: '31.5%', minHeight: 108, backgroundColor: '#FFFFFF', borderColor: '#E0E8F2', borderWidth: 1, borderRadius: 19, alignItems: 'center', justifyContent: 'center', padding: 8 },
  serviceIconBox: { width: 43, height: 43, borderRadius: 14, backgroundColor: '#EDF3FF', alignItems: 'center', justifyContent: 'center', marginBottom: 7 },
  serviceName: { color: '#344563', fontSize: 11, textAlign: 'center', fontWeight: '600' },
  noResults: { color: '#8491A5', fontSize: 15, textAlign: 'center', marginTop: 26 },
});
