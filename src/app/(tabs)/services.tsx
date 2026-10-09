import { useState } from 'react';
import { useRouter, type Href } from 'expo-router';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from '@/components/native';
import { DeviceIcon } from '@/components/DeviceIcon';
import { useAppSettings } from '@/lib/app-settings';

const services = [
  { name: 'TV Repair', icon: '📺', symbol: 'tv', detail: 'LCD, LED, Smart TV' },
  { name: 'Refrigerator Repair', icon: '❄️', symbol: 'refrigerator', detail: 'All brands and models' },
  { name: 'Washing Machine Repair', icon: '🫧', symbol: 'washer', detail: 'Front load and top load' },
  { name: 'Microwave Repair', icon: '♨️', symbol: 'microwave', detail: 'All types of microwaves' },
  { name: 'Sound System Repair', icon: '🔊', symbol: 'speaker', detail: 'Home and professional audio' },
  { name: 'Other Electronics Repair', icon: '💻', symbol: 'laptop', detail: 'Computers and other devices' },
];

export default function ServicesScreen() {
  const router = useRouter();
  const { t } = useAppSettings();
  const [searchText, setSearchText] = useState('');
  const search = searchText.trim().toLowerCase();
  const filteredServices = services.filter((service) =>
    `${service.name} ${service.detail} ${t(service.name)} ${t(service.detail)}`.toLowerCase().includes(search),
  );

  function openService(service: (typeof services)[number]) {
    router.push({ pathname: '/service-details', params: { service: service.name, icon: service.icon, symbol: service.symbol, detail: service.detail } } as unknown as Href);
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Pressable style={styles.backButton} onPress={() => router.canGoBack() ? router.back() : router.replace('/home' as Href)}>
            <Text style={styles.backText}>‹</Text>
          </Pressable>
          <Text style={styles.headerTitle}>Services</Text>
          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.searchWrap}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput value={searchText} onChangeText={setSearchText} placeholder="Search services..." placeholderTextColor="#8491A5" style={styles.search} autoCapitalize="none" autoCorrect={false} />
        </View>

        <Text style={styles.sectionTitle}>Choose a service</Text>

        {filteredServices.map((service) => (
          <Pressable key={service.name} style={styles.serviceCard} onPress={() => openService(service)}>
            <View style={styles.iconBox}>
              <DeviceIcon name={service.symbol} fallback={service.icon} size={34} />
            </View>
            <View style={styles.serviceInfo}>
              <Text style={styles.serviceName}>{service.name}</Text>
              <Text style={styles.serviceDetail}>{service.detail}</Text>
            </View>
            <Text style={styles.arrow}>›</Text>
          </Pressable>
        ))}

        {filteredServices.length === 0 && <Text style={styles.noResults}>{t('No services found for')} “{searchText}”.</Text>}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F5F8FC' },
  content: { flexGrow: 1, paddingHorizontal: 20, paddingBottom: 24 },
  header: { height: 78, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backButton: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E0E8F2', alignItems: 'center', justifyContent: 'center' },
  backText: { color: '#14284B', fontSize: 32, lineHeight: 38 },
  headerTitle: { color: '#14284B', fontSize: 24, fontWeight: '800' },
  headerSpacer: { width: 48 },
  searchWrap: { height: 54, flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderColor: '#E0E8F2', borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, marginTop: 12, marginBottom: 25 },
  searchIcon: { color: '#8491A5', fontSize: 22, marginRight: 8 },
  search: { flex: 1, height: '100%', color: '#14284B', fontSize: 15 },
  sectionTitle: { color: '#14284B', fontSize: 20, fontWeight: '800', marginBottom: 14 },
  serviceCard: { minHeight: 96, flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderColor: '#E0E8F2', borderWidth: 1, borderRadius: 21, padding: 13, marginBottom: 12 },
  iconBox: { width: 60, height: 60, borderRadius: 17, backgroundColor: '#EDF3FF', alignItems: 'center', justifyContent: 'center', marginRight: 14 },
  serviceInfo: { flex: 1 },
  serviceName: { color: '#14284B', fontSize: 16, fontWeight: '800' },
  serviceDetail: { color: '#8491A5', fontSize: 13, marginTop: 5 },
  arrow: { color: '#8491A5', fontSize: 30, marginLeft: 8 },
  noResults: { color: '#8491A5', fontSize: 15, textAlign: 'center', marginTop: 24 },
});
