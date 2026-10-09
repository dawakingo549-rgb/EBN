import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from '@/components/native';
import { useAppSettings } from '@/lib/app-settings';
import { isPreviewMode } from '@/lib/demo-mode';
import { listAvailableTechnicians, type TechnicianOption } from '@/lib/bookings';


const dates = ['Oct 7', 'Oct 8', 'Oct 9', 'Oct 10'];
const times = ['10 AM–12 PM', '12 PM–2 PM', '2 PM–4 PM'];

export default function ScheduleScreen() {
  const { settings } = useAppSettings();
  const [address, setAddress] = useState('');
  const router = useRouter();
  const requestDetails = useLocalSearchParams<{
  brand?: string | string[];
  model?: string | string[];
  problem?: string | string[];
}>();

const brand = Array.isArray(requestDetails.brand)
  ? requestDetails.brand[0] ?? ''
  : requestDetails.brand ?? '';

const model = Array.isArray(requestDetails.model)
  ? requestDetails.model[0] ?? ''
  : requestDetails.model ?? '';

const problem = Array.isArray(requestDetails.problem)
  ? requestDetails.problem[0] ?? ''
  : requestDetails.problem ?? '';
  const { service } = useLocalSearchParams<{ service?: string }>();
  const [selectedDate, setSelectedDate] = useState(dates[0]);
  const [selectedTime, setSelectedTime] = useState(times[0]);
  const [technicians, setTechnicians] = useState<TechnicianOption[]>([]);
  const [selectedTechnicianId, setSelectedTechnicianId] = useState('');
  const [technicianLoading, setTechnicianLoading] = useState(false);
  const [technicianError, setTechnicianError] = useState('');
  useEffect(() => {
    let active = true;
    setTechnicianLoading(true);
    setTechnicianError('');
    listAvailableTechnicians(String(service || 'Electronics Repair'), selectedDate, selectedTime, address)
      .then((items) => {
        if (!active) return;
        setTechnicians(items);
        setSelectedTechnicianId((current) => items.some((item) => item.id === current) ? current : '');
      })
      .catch((error: unknown) => {
        if (active) setTechnicianError(error instanceof Error ? error.message : 'Could not load technician availability.');
      })
      .finally(() => { if (active) setTechnicianLoading(false); });
    return () => { active = false; };
  }, [address, selectedDate, selectedTime, service]);
  useEffect(() => {
    if (!address && settings.addresses[0]) setAddress(settings.addresses[0]);
  }, [address, settings.addresses]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.back}>‹  Back</Text>
        </Pressable>

        <Text style={styles.title}>Schedule your service</Text>
        <Text style={styles.subtitle}>{service || 'Electronics Repair'}</Text>

        <Text style={styles.label}>Choose a date</Text>
        <View style={styles.options}>
          {dates.map((date) => (
            <Pressable
              key={date}
              style={[styles.option, selectedDate === date && styles.selected]}
              onPress={() => setSelectedDate(date)}
            >
              <Text style={[styles.optionText, selectedDate === date && styles.selectedText]}>
                {date}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Choose a time</Text>
        {times.map((time) => (
          <Pressable
            key={time}
            style={[styles.timeOption, selectedTime === time && styles.selected]}
            onPress={() => setSelectedTime(time)}
          >
            <Text style={[styles.optionText, selectedTime === time && styles.selectedText]}>
              {time}
            </Text>
          </Pressable>
        ))}

        <Text style={styles.label}>Service location</Text>
        <TextInput
             value={address}
onChangeText={setAddress}
          style={styles.address}
          placeholder="Enter your address"
          placeholderTextColor="#8491A5"
        />
        {settings.addresses.length > 0 ? <View style={styles.savedAddresses}>
          <Text style={styles.savedLabel}>Saved addresses</Text>
          {settings.addresses.map((savedAddress, index) => <Pressable key={`${savedAddress}-${index}`} style={[styles.savedAddress, address === savedAddress && styles.selected]} onPress={() => setAddress(savedAddress)}><Text style={[styles.optionText, address === savedAddress && styles.selectedText]}>{savedAddress}{index === 0 ? ' · Default' : ''}</Text></Pressable>)}
        </View> : null}

        <Text style={styles.label}>Technician preference (optional)</Text>
        <Text style={styles.preferenceHint}>You can request a qualified technician. The admin confirms the final assignment based on service, area, and appointment availability.</Text>
        <Pressable style={[styles.timeOption, !selectedTechnicianId && styles.selected]} onPress={() => setSelectedTechnicianId('')}>
          <Text style={[styles.optionText, !selectedTechnicianId && styles.selectedText]}>No preference — assign the best available technician</Text>
        </Pressable>
        {technicianLoading ? <Text style={styles.availabilityText}>Checking approved technicians for this appointment…</Text> : null}
        {technicianError ? <Text accessibilityRole="alert" style={styles.availabilityError}>{technicianError}</Text> : null}
        {!technicianLoading && !technicianError && technicians.length === 0 ? (
          <Text style={styles.availabilityText}>{isPreviewMode() ? 'Preview mode does not show real technician profiles.' : 'No approved technician is currently available for this service, area, and time. Choose no preference to let the admin arrange it.'}</Text>
        ) : null}
        {technicians.map((technician) => {
          const selected = selectedTechnicianId === technician.id;
          return (
            <Pressable key={technician.id} style={[styles.technicianCard, selected && styles.technicianCardSelected]} onPress={() => setSelectedTechnicianId(technician.id)}>
              <View style={styles.technicianHeader}>
                <Text style={styles.technicianName}>{technician.full_name}</Text>
                <Text style={[styles.selectLabel, selected && styles.selectedText]}>{selected ? 'Selected' : 'Choose'}</Text>
              </View>
              <Text style={styles.technicianMeta}>{technician.years_experience} years experience{technician.service_area ? ` · ${technician.service_area}` : ''}</Text>
              {technician.technician_bio ? <Text style={styles.technicianMeta}>{technician.technician_bio}</Text> : null}
              {technician.technician_services.length ? <Text style={styles.technicianMeta}>Services: {technician.technician_services.join(', ')}</Text> : null}
            </Pressable>
          );
        })}

        <Pressable
  style={styles.button}
  onPress={() =>
    router.push({
      pathname: '/booking-review',
      params: {
        service: String(service || 'Electronics Repair'),
        preferredTechnicianId: selectedTechnicianId,
        preferredTechnicianName: technicians.find((tech) => tech.id === selectedTechnicianId)?.full_name ?? '',
        date: selectedDate,
        time: selectedTime,
        address,
        brand,
        model,
        problem,
      },
    } as unknown as import('expo-router').Href)
  }
>
  <Text style={styles.buttonText}>Continue</Text>
</Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F5F8FC' },
  content: { padding: 22 },
  back: { color: '#1769E8', fontSize: 16, marginBottom: 24 },
  title: { color: '#102447', fontSize: 24, fontWeight: '800' },
  subtitle: { color: '#8491A5', fontSize: 14, marginTop: 6, marginBottom: 28 },
  label: { color: '#102447', fontSize: 15, fontWeight: '700', marginBottom: 12, marginTop: 12 },
  options: { flexDirection: 'row', gap: 8 },
  option: {
    flex: 1, paddingVertical: 13, borderRadius: 12, backgroundColor: '#FFFFFF',
    alignItems: 'center', borderWidth: 1, borderColor: '#E4EAF2',
  },
  optionText: { color: '#35445D', fontSize: 12, fontWeight: '600' },
  selected: { backgroundColor: '#1769E8', borderColor: '#1769E8' },
  selectedText: { color: '#FFFFFF' },
  timeOption: {
    backgroundColor: '#FFFFFF', borderColor: '#E4EAF2', borderWidth: 1,
    borderRadius: 12, padding: 15, marginBottom: 9,
  },
  address: {
    backgroundColor: '#FFFFFF', borderColor: '#E4EAF2', borderWidth: 1,
    borderRadius: 12, padding: 15, color: '#17243A', marginBottom: 24,
  },
  button: {
    height: 52, backgroundColor: '#1769E8', borderRadius: 14,
    alignItems: 'center', justifyContent: 'center',
  },
  buttonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  savedAddresses: { marginTop: -12, marginBottom: 18, gap: 8 },
  savedLabel: { color: '#102447', fontSize: 13, fontWeight: '700' },
  savedAddress: { padding: 12, borderRadius: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E4EAF2' },
  preferenceHint: { color: '#8491A5', fontSize: 13, lineHeight: 19, marginTop: -4, marginBottom: 12 },
  availabilityText: { color: '#8491A5', fontSize: 13, lineHeight: 19, paddingVertical: 8 },
  availabilityError: { color: '#B42318', fontSize: 13, lineHeight: 19, paddingVertical: 8 },
  technicianCard: { backgroundColor: '#FFFFFF', borderColor: '#E4EAF2', borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 10 },
  technicianCardSelected: { borderColor: '#1769E8', backgroundColor: '#EAF2FF' },
  technicianHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  technicianName: { color: '#102447', fontSize: 15, fontWeight: '700', flex: 1 },
  selectLabel: { color: '#1769E8', fontSize: 12, fontWeight: '700' },
  technicianMeta: { color: '#64748B', fontSize: 12, lineHeight: 18, marginTop: 5 },
});
